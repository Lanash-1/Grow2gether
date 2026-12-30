-- XP and levels.
--
-- XP is kept as a ledger: one row per thing that earned it, with the total
-- on the person's profile. Each thing earns once ("source" is unique per
-- person), so undoing and redoing a check-in earns nothing extra. XP follows
-- the record it was earned for: undo the check-in, untick the milestone or
-- delete the goal, and the XP goes too. Streak milestones, cheers and nudge
-- assists stay once earned.
--
-- | Earned for                                              | XP                      |
-- | A completed check-in                                    | 10                      |
-- | Every habit scheduled that day done                     | 15                      |
-- | A streak reaching 7 / 30 / 100 / 365                    | 50 / 200 / 500 / 1000   |
-- | A goal milestone ticked                                 | 30                      |
-- | A goal achieved                                         | 200                     |
-- | Reacting to or commenting on a friend's post (10 a day) | 2                       |
-- | A nudge answered by a check-in within 3 hours (5 a day) | 5                       |

create table public.xp_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (
    kind in (
      'checkin', 'day_complete', 'streak_milestone', 'goal_milestone', 'goal_achieved',
      'cheer', 'nudge_assist'
    )
  ),
  amount integer not null check (amount > 0),
  -- What earned it, such as `checkin:<habit>:<date>`. Earned once per person.
  source text not null,
  -- The person's day it counts for: daily limits are counted on it.
  local_date date not null,
  -- The habit or goal it was earned on, as "emoji title", for the history.
  label text,
  created_at timestamptz not null default now(),
  unique (user_id, source)
);

comment on table public.xp_events is 'XP ledger. profiles.xp is its sum.';

create index xp_events_user_created_idx on public.xp_events (user_id, created_at desc);
create index xp_events_user_kind_date_idx on public.xp_events (user_id, kind, local_date);

alter table public.xp_events enable row level security;

create policy "People read their own XP history"
on public.xp_events for select to authenticated
using (user_id = (select auth.uid()));

grant select on public.xp_events to authenticated;

-- ---------------------------------------------------------------------------
-- Levels
-- ---------------------------------------------------------------------------

-- The level a total of XP amounts to, from 1. Mirrors `levels.ts` in the app:
-- Seed, Sprout, Sapling, Tree, Grove, Forest.
create function private.level_for_xp(p_xp integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select count(*)::integer
  from unnest(array[0, 100, 400, 1200, 3000, 7000]) as threshold
  where p_xp >= threshold;
$$;

-- Reaching a level is news for the person's circles.
alter table public.feed_events
  drop constraint feed_events_kind_check,
  add constraint feed_events_kind_check check (
    kind in (
      'checkin', 'streak_milestone', 'streak_ended', 'member_joined',
      'goal_progress', 'goal_achieved', 'challenge_created', 'challenge_joined',
      'level_up'
    )
  );

-- A level is announced once per circle, even if XP dips below it and comes back.
create unique index feed_events_level_up_once
on public.feed_events (circle_id, actor_id, (data ->> 'level'))
where kind = 'level_up';

-- ---------------------------------------------------------------------------
-- The ledger
-- ---------------------------------------------------------------------------

-- Gives `p_user_id` XP for `p_source`, unless they already have it or have
-- reached today's limit for this kind. `p_local_date` defaults to their today.
create function private.award_xp(
  p_user_id uuid,
  p_kind text,
  p_amount integer,
  p_source text,
  p_label text default null,
  p_daily_cap integer default null,
  p_local_date date default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_date date;
begin
  select coalesce(p_local_date, (now() at time zone p.timezone)::date) into v_date
  from public.profiles p
  where p.id = p_user_id;
  -- Their account is gone or going.
  if not found then
    return;
  end if;

  if p_daily_cap is not null and (
    select count(*) from public.xp_events x
    where x.user_id = p_user_id and x.kind = p_kind and x.local_date = v_date
  ) >= p_daily_cap then
    return;
  end if;

  insert into public.xp_events (user_id, kind, amount, source, local_date, label)
  values (p_user_id, p_kind, p_amount, p_source, v_date, p_label)
  on conflict (user_id, source) do nothing;
end;
$$;

create function private.revoke_xp(p_user_id uuid, p_source text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.xp_events x where x.user_id = p_user_id and x.source = p_source;
$$;

-- Keeps the total on the profile, tells the person's devices, and posts a
-- level reached to their circles.
create function private.xp_events_apply()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_change integer;
  v_before integer;
  v_after integer;
begin
  if tg_op = 'DELETE' then
    v_user := old.user_id;
    v_change := -old.amount;
  else
    v_user := new.user_id;
    v_change := new.amount;
  end if;

  update public.profiles p
  set xp = greatest(0, p.xp + v_change)
  where p.id = v_user
  returning p.xp - v_change, p.xp into v_before, v_after;
  -- Their account is being deleted, and the ledger with it.
  if not found then
    return null;
  end if;

  perform private.announce('user:' || v_user, 'xp');

  if private.level_for_xp(v_after) <> private.level_for_xp(v_before) then
    if v_after > v_before then
      insert into public.feed_events (circle_id, actor_id, kind, data)
      select
        m.circle_id, v_user, 'level_up',
        jsonb_build_object('level', private.level_for_xp(v_after))
      from public.circle_members m
      where m.user_id = v_user
      on conflict do nothing;
    end if;
    -- Circle mates see the level beside the person's character.
    perform private.announce('circle:' || m.circle_id, 'members')
    from public.circle_members m
    where m.user_id = v_user;
  end if;
  return null;
end;
$$;

create trigger xp_events_apply
after insert or delete on public.xp_events
for each row execute function private.xp_events_apply();

-- ---------------------------------------------------------------------------
-- Check-ins, full days, streaks and answered nudges
-- ---------------------------------------------------------------------------

-- Whether every habit scheduled for `p_date` is done, and at least one is.
-- Habits counted per week have no set days, so they neither earn nor block it.
create function private.day_is_complete(p_user_id uuid, p_date date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.checkins c
    join public.habits h on h.id = c.habit_id
    where c.user_id = p_user_id
      and c.local_date = p_date
      and c.completed
      and h.archived_at is null
      and h.schedule_type <> 'weekly'
  ) and not exists (
    select 1 from public.habits h
    where h.owner_id = p_user_id
      and h.archived_at is null
      and h.start_date <= p_date
      and (
        h.schedule_type = 'daily'
        or (h.schedule_type = 'weekdays' and extract(isodow from p_date)::smallint = any (h.weekdays))
      )
      and not exists (
        select 1 from public.checkins c
        where c.habit_id = h.id and c.local_date = p_date and c.completed
      )
  );
$$;

-- Gives or takes back the bonus for a full day. Only today and yesterday can
-- still change: older days stay as they were, whatever happens to the habits.
create function private.refresh_day_bonus(p_user_id uuid, p_date date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date;
begin
  select (now() at time zone p.timezone)::date into v_today
  from public.profiles p
  where p.id = p_user_id;
  if not found or p_date is null or p_date < v_today - 1 or p_date > v_today then
    return;
  end if;

  if private.day_is_complete(p_user_id, p_date) then
    perform private.award_xp(
      p_user_id, 'day_complete', 15, 'day:' || p_date, p_local_date => p_date
    );
  else
    perform private.revoke_xp(p_user_id, 'day:' || p_date);
  end if;
end;
$$;

-- Runs after the streak has been brought up to date (triggers on a table
-- fire in order of their names).
create function private.checkins_xp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.checkins;
  v_label text;
  v_streak integer;
  v_weekly boolean;
  v_nudge record;
begin
  if tg_op = 'DELETE' then
    v_row := old;
  else
    v_row := new;
  end if;

  -- A check-in moved to another day leaves the old day behind.
  if tg_op = 'UPDATE' and old.local_date <> new.local_date then
    perform private.revoke_xp(old.user_id, 'checkin:' || old.habit_id || ':' || old.local_date);
    perform private.refresh_day_bonus(old.user_id, old.local_date);
  end if;

  if tg_op <> 'DELETE' and new.completed then
    select h.emoji || ' ' || h.title, h.schedule_type = 'weekly' into v_label, v_weekly
    from public.habits h
    where h.id = new.habit_id;

    perform private.award_xp(
      new.user_id, 'checkin', 10, 'checkin:' || new.habit_id || ':' || new.local_date,
      v_label, p_local_date => new.local_date
    );

    select s.current_streak into v_streak
    from public.habit_stats s
    where s.habit_id = new.habit_id;
    perform private.award_xp(
      new.user_id, 'streak_milestone', m.xp, 'streak:' || new.habit_id || ':' || m.length,
      v_label || ' · ' || m.length || case when v_weekly then '-week streak' else '-day streak' end
    )
    from (values (7, 50), (30, 200), (100, 500), (365, 1000)) as m (length, xp)
    where m.length <= coalesce(v_streak, 0);

    -- Whoever nudged in the last three hours helped.
    if tg_op = 'INSERT' or not old.completed then
      for v_nudge in
        select n.id, n.sender_id
        from public.nudges n
        where n.habit_id = new.habit_id
          and n.local_date = new.local_date
          and n.created_at > now() - interval '3 hours'
      loop
        perform private.award_xp(
          v_nudge.sender_id, 'nudge_assist', 5, 'nudge:' || v_nudge.id, v_label, 5
        );
      end loop;
    end if;
  else
    perform private.revoke_xp(
      v_row.user_id, 'checkin:' || v_row.habit_id || ':' || v_row.local_date
    );
  end if;

  perform private.refresh_day_bonus(v_row.user_id, v_row.local_date);
  return null;
end;
$$;

create trigger checkins_xp
after insert or delete or update of completed, local_date on public.checkins
for each row execute function private.checkins_xp();

-- Adding, archiving or rescheduling a habit changes what a full day is.
create function private.habits_xp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_today date;
begin
  if tg_op = 'DELETE' then
    v_owner := old.owner_id;
  else
    v_owner := new.owner_id;
  end if;
  select (now() at time zone p.timezone)::date into v_today
  from public.profiles p
  where p.id = v_owner;
  perform private.refresh_day_bonus(v_owner, v_today);
  return null;
end;
$$;

create trigger habits_xp
after insert or delete
  or update of archived_at, schedule_type, weekdays, times_per_week, start_date
on public.habits
for each row execute function private.habits_xp();

-- ---------------------------------------------------------------------------
-- Goals
-- ---------------------------------------------------------------------------

create function private.goal_updates_xp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.milestone_id is not null then
      perform private.revoke_xp(old.user_id, 'goal_milestone:' || old.milestone_id);
    end if;
  elsif new.milestone_id is not null then
    perform private.award_xp(
      new.user_id, 'goal_milestone', 30, 'goal_milestone:' || new.milestone_id,
      (select g.emoji || ' ' || g.title from public.goals g where g.id = new.goal_id)
    );
  end if;
  return null;
end;
$$;

create trigger goal_updates_xp
after insert or delete on public.goal_updates
for each row execute function private.goal_updates_xp();

create function private.goals_xp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.revoke_xp(old.owner_id, 'goal:' || old.id);
  elsif new.status = 'achieved' and old.status <> 'achieved' then
    perform private.award_xp(
      new.owner_id, 'goal_achieved', 200, 'goal:' || new.id, new.emoji || ' ' || new.title
    );
  elsif old.status = 'achieved' and new.status <> 'achieved' then
    perform private.revoke_xp(new.owner_id, 'goal:' || new.id);
  end if;
  return null;
end;
$$;

create trigger goals_xp
after delete or update of status on public.goals
for each row execute function private.goals_xp();

-- ---------------------------------------------------------------------------
-- Cheering friends on
-- ---------------------------------------------------------------------------

-- A reaction or a comment on someone else's post: once per post, ten a day.
create function private.responses_xp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.feed_events e
    where e.id = new.event_id and e.actor_id <> new.user_id
  ) then
    perform private.award_xp(new.user_id, 'cheer', 2, 'cheer:' || new.event_id, null, 10);
  end if;
  return null;
end;
$$;

create trigger reactions_xp
after insert on public.reactions
for each row execute function private.responses_xp();

create trigger comments_xp
after insert on public.comments
for each row execute function private.responses_xp();

-- ---------------------------------------------------------------------------
-- Level-ups in the inbox wording
-- ---------------------------------------------------------------------------

-- What a post is about, for notifications of reactions and comments on it.
create or replace function private.event_label(p_event public.feed_events)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case p_event.kind
    when 'member_joined' then
      'You joined ' || (select c.name from public.circles c where c.id = p_event.circle_id)
    when 'streak_milestone' then
      private.event_subject(p_event) || ': ' || (p_event.data ->> 'streak') || (
        select case when h.schedule_type = 'weekly' then '-week streak' else '-day streak' end
        from public.habits h
        where h.id = p_event.habit_id
      )
    when 'streak_ended' then private.event_subject(p_event) || ': streak ended'
    when 'goal_achieved' then private.event_subject(p_event) || ': achieved'
    when 'challenge_created' then private.event_subject(p_event) || ': new challenge'
    when 'challenge_joined' then private.event_subject(p_event) || ': joined'
    when 'level_up' then 'You reached level ' || (p_event.data ->> 'level')
    else private.event_subject(p_event)
  end;
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------

revoke execute on all functions in schema private from public, anon;
