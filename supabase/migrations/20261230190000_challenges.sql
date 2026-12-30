-- Challenges: a habit a circle takes on together.
-- A challenge holds the habit's definition and belongs to a circle. Each
-- member who joins gets a habit of their own linked to it, shared with the
-- circle and held to the challenge's definition while the challenge runs.
-- Clients read the table directly; every change goes through the functions
-- at the end of this file.

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles (id) on delete cascade,
  -- Who started it. They and the circle's owner can change, end or delete it.
  created_by uuid references public.profiles (id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 60),
  emoji text not null default '🏁' check (char_length(emoji) between 1 and 8),
  color text not null default 'grape'
    check (color in ('leaf', 'sun', 'coral', 'sky', 'grape', 'pink')),
  -- The same definition a habit has; see public.habits.
  kind text not null default 'check' check (kind in ('check', 'count')),
  target numeric(10, 2) check (target > 0 and target <= 100000),
  unit text check (char_length(unit) between 1 and 16),
  schedule_type text not null default 'daily'
    check (schedule_type in ('daily', 'weekdays', 'weekly')),
  weekdays smallint[],
  times_per_week smallint check (times_per_week between 1 and 7),
  -- The first day that counts and, if the challenge has one, the last.
  start_date date not null,
  end_date date,
  -- Set when the challenge is stopped before its last day.
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint challenges_dates check (end_date is null or end_date >= start_date),
  constraint challenges_count_fields check ((kind = 'count') = (target is not null)),
  constraint challenges_unit_needs_count check (unit is null or kind = 'count'),
  constraint challenges_schedule_fields check (
    (schedule_type = 'daily' and weekdays is null and times_per_week is null)
    or (
      schedule_type = 'weekdays' and times_per_week is null
      and weekdays is not null
      and cardinality(weekdays) between 1 and 7
      and weekdays <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]
    )
    or (schedule_type = 'weekly' and weekdays is null and times_per_week is not null)
  )
);

comment on table public.challenges is 'Habits a circle takes on together.';

create index challenges_circle_id_idx on public.challenges (circle_id);
create index challenges_created_by_idx on public.challenges (created_by);

create trigger challenges_set_updated_at
before update on public.challenges
for each row execute function public.set_updated_at();

-- Taking part is having a habit linked to the challenge. Deleting the
-- challenge leaves each habit with its owner as an ordinary one.
alter table public.habits
  add column challenge_id uuid references public.challenges (id) on delete set null;

create unique index habits_challenge_owner_idx
on public.habits (challenge_id, owner_id)
where challenge_id is not null;

alter table public.challenges enable row level security;

create policy "Members read their circles' challenges"
on public.challenges for select to authenticated
using (circle_id in (select private.my_circle_ids()));

grant select on public.challenges to authenticated;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Whether a challenge is finished on `p_today`: stopped, or past its last day.
create function private.challenge_is_over(p_challenge public.challenges, p_today date)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_challenge.ended_at is not null
    or (p_challenge.end_date is not null and p_challenge.end_date < p_today);
$$;

-- The challenge, if the signed-in person may manage it: they started it or
-- own its circle, and are still in the circle.
create function private.my_challenge(p_challenge_id uuid)
returns public.challenges
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_challenge public.challenges;
begin
  select c.* into v_challenge
  from public.challenges c
  join public.circles k on k.id = c.circle_id
  where c.id = p_challenge_id
    and (c.created_by = v_user or k.owner_id = v_user)
    and exists (
      select 1 from public.circle_members m
      where m.circle_id = c.circle_id and m.user_id = v_user
    );
  if not found then
    raise exception 'Only the person who started the challenge or the circle owner can do that.';
  end if;
  return v_challenge;
end;
$$;

-- Gives `p_user` their habit for a challenge: the challenge's definition,
-- shared with its circle, expected from the later of today and the first day.
create function private.add_challenge_habit(
  p_challenge public.challenges,
  p_user uuid,
  p_reminder_times time[]
)
returns public.habits
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date;
  v_habit public.habits;
begin
  if (
    select count(*) from public.habits where owner_id = p_user and archived_at is null
  ) >= 50 then
    raise exception 'You can have at most 50 active habits. Archive one first.';
  end if;
  select (now() at time zone p.timezone)::date into v_today
  from public.profiles p
  where p.id = p_user;

  insert into public.habits (
    owner_id, title, emoji, color, kind, target, unit,
    schedule_type, weekdays, times_per_week, reminder_times, start_date, challenge_id
  )
  values (
    p_user, p_challenge.title, p_challenge.emoji, p_challenge.color,
    p_challenge.kind, p_challenge.target, p_challenge.unit,
    p_challenge.schedule_type, p_challenge.weekdays, p_challenge.times_per_week,
    coalesce((select array_agg(distinct t order by t) from unnest(p_reminder_times) as t), '{}'),
    greatest(v_today, p_challenge.start_date),
    p_challenge.id
  )
  returning * into v_habit;

  insert into public.habit_shares (habit_id, circle_id)
  values (v_habit.id, p_challenge.circle_id);
  return v_habit;
end;
$$;

-- Someone who leaves a circle takes their shared habits and goals out of it,
-- and drops out of its challenges; the habits stay with them.
create or replace function private.circle_members_unshare()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.habit_shares s
  using public.habits h
  where s.habit_id = h.id
    and s.circle_id = old.circle_id
    and h.owner_id = old.user_id;
  delete from public.goal_shares s
  using public.goals g
  where s.goal_id = g.id
    and s.circle_id = old.circle_id
    and g.owner_id = old.user_id;
  update public.habits h
  set challenge_id = null
  from public.challenges c
  where h.challenge_id = c.id
    and c.circle_id = old.circle_id
    and h.owner_id = old.user_id;
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Challenges in the feed and the inbox
-- ---------------------------------------------------------------------------

alter table public.feed_events
  add column challenge_id uuid references public.challenges (id) on delete cascade,
  drop constraint feed_events_kind_check,
  drop constraint feed_events_subject,
  -- challenge_created: someone started a challenge. challenge_joined: someone
  -- else joined it.
  add constraint feed_events_kind_check check (
    kind in (
      'checkin', 'streak_milestone', 'streak_ended', 'member_joined',
      'goal_progress', 'goal_achieved', 'challenge_created', 'challenge_joined'
    )
  ),
  add constraint feed_events_subject check (
    case
      when kind in ('checkin', 'streak_milestone', 'streak_ended') then
        habit_id is not null and goal_id is null and challenge_id is null
      when kind in ('goal_progress', 'goal_achieved') then
        goal_id is not null and habit_id is null and challenge_id is null
      when kind in ('challenge_created', 'challenge_joined') then
        challenge_id is not null and habit_id is null and goal_id is null
      else habit_id is null and goal_id is null and challenge_id is null
    end
  );

create index feed_events_challenge_id_idx on public.feed_events (challenge_id);

-- A new challenge is news of its own kind, so people can switch it off.
create or replace function private.notification_types()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'reminder', 'end_of_day', 'streak_at_risk',
    'nudge', 'nudge_reply',
    'reaction', 'comment', 'friend_milestone', 'member_joined',
    'last_one_pending', 'new_challenge', 'chat', 'weekly_recap'
  ];
$$;

-- A new challenge counts toward the daily limit on pushes about other
-- people's activity; otherwise as before.
create or replace function private.push_decision(
  p_user_id uuid,
  p_type text,
  p_circle_id uuid default null
)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_settings public.user_settings;
  v_timezone text;
  v_local timestamp;
  v_now time;
  v_capped constant text[] :=
    array['reaction', 'comment', 'friend_milestone', 'member_joined', 'new_challenge'];
begin
  select s.* into v_settings from public.user_settings s where s.user_id = p_user_id;
  select p.timezone into v_timezone from public.profiles p where p.id = p_user_id;
  v_local := now() at time zone coalesce(v_timezone, 'UTC');
  v_now := v_local::time;

  if p_type = any (v_settings.muted_types) then
    return 'type_off';
  end if;

  if p_circle_id is not null and exists (
    select 1 from public.circle_mutes m
    where m.circle_id = p_circle_id and m.user_id = p_user_id
  ) then
    return 'circle_muted';
  end if;

  if v_settings.quiet_hours and p_type <> 'reminder' and (
    case
      when v_settings.quiet_start < v_settings.quiet_end
        then v_now >= v_settings.quiet_start and v_now < v_settings.quiet_end
      -- The window runs over midnight.
      when v_settings.quiet_start > v_settings.quiet_end
        then v_now >= v_settings.quiet_start or v_now < v_settings.quiet_end
      else false
    end
  ) then
    return 'quiet_hours';
  end if;

  if p_type = any (v_capped) and (
    select count(*) from public.notifications n
    where n.user_id = p_user_id
      and n.type = any (v_capped)
      and n.push_state in ('pending', 'sending', 'sent')
      and (n.created_at at time zone v_timezone)::date = v_local::date
  ) >= 5 then
    return 'daily_cap';
  end if;

  if not exists (select 1 from public.push_tokens t where t.user_id = p_user_id) then
    return 'no_device';
  end if;

  return null;
end;
$$;

alter table public.notifications
  add column challenge_id uuid references public.challenges (id) on delete cascade;

create index notifications_challenge_id_idx on public.notifications (challenge_id);

-- `private.notify` gains the challenge a notification is about.
drop function private.notify(uuid, text, text, text, uuid, uuid, uuid, uuid, uuid, uuid);

create function private.notify(
  p_user_id uuid,
  p_type text,
  p_title text,
  p_body text,
  p_actor_id uuid default null,
  p_circle_id uuid default null,
  p_habit_id uuid default null,
  p_event_id uuid default null,
  p_nudge_id uuid default null,
  p_goal_id uuid default null,
  p_challenge_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text;
  v_id uuid;
begin
  if not exists (select 1 from public.profiles p where p.id = p_user_id) then
    return null;
  end if;
  v_note := private.push_decision(p_user_id, p_type, p_circle_id);
  if v_note = 'type_off' and p_type in ('reminder', 'end_of_day', 'streak_at_risk') then
    return null;
  end if;

  insert into public.notifications (
    user_id, type, actor_id, circle_id, habit_id, event_id, nudge_id, goal_id, challenge_id,
    title, body, push_state, push_note
  )
  values (
    p_user_id, p_type, p_actor_id, p_circle_id, p_habit_id, p_event_id, p_nudge_id, p_goal_id,
    p_challenge_id, p_title, p_body,
    case when v_note is null then 'pending' else 'skipped' end, v_note
  )
  returning id into v_id;
  return v_id;
end;
$$;

-- The habit, goal or challenge a post is about, as "emoji title"; null for
-- other posts.
create or replace function private.event_subject(p_event public.feed_events)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select h.emoji || ' ' || h.title from public.habits h where h.id = p_event.habit_id),
    (select g.emoji || ' ' || g.title from public.goals g where g.id = p_event.goal_id),
    (select c.emoji || ' ' || c.title from public.challenges c where c.id = p_event.challenge_id)
  );
$$;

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
    else private.event_subject(p_event)
  end;
$$;

-- Someone joining, reaching a streak milestone, achieving a goal or starting
-- a challenge tells the rest of the circle.
create or replace function private.feed_events_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_circle text;
  v_title text;
begin
  if new.kind not in ('member_joined', 'streak_milestone', 'goal_achieved', 'challenge_created') then
    return null;
  end if;
  select p.display_name into v_name from public.profiles p where p.id = new.actor_id;
  select c.name into v_circle from public.circles c where c.id = new.circle_id;

  if new.kind = 'member_joined' then
    perform private.notify(
      m.user_id, 'member_joined',
      v_name || ' joined ' || v_circle,
      'Say hi and cheer them on.',
      new.actor_id, new.circle_id, null, new.id
    )
    from public.circle_members m
    where m.circle_id = new.circle_id and m.user_id <> new.actor_id;
    return null;
  end if;

  if new.kind = 'challenge_created' then
    perform private.notify(
      m.user_id, 'new_challenge',
      v_name || ' started a challenge',
      private.event_subject(new) || '. Join in ' || v_circle || '.',
      new.actor_id, new.circle_id, null, new.id,
      p_challenge_id => new.challenge_id
    )
    from public.circle_members m
    where m.circle_id = new.circle_id and m.user_id <> new.actor_id;
    return null;
  end if;

  if new.kind = 'goal_achieved' then
    v_title := v_name || ' achieved a goal';
  else
    select v_name || ' hit a ' || (new.data ->> 'streak')
      || case when h.schedule_type = 'weekly' then '-week streak' else '-day streak' end
    into v_title
    from public.habits h
    where h.id = new.habit_id;
  end if;

  perform private.notify(
    m.user_id, 'friend_milestone',
    v_title,
    private.event_subject(new) || '. Cheer them on in ' || v_circle || '.',
    new.actor_id, new.circle_id, new.habit_id, new.id,
    p_goal_id => new.goal_id
  )
  from public.circle_members m
  where m.circle_id = new.circle_id
    and m.user_id <> new.actor_id
    -- Something shared with two circles is one piece of news for someone in both.
    and not exists (
      select 1 from public.notifications n
      where n.user_id = m.user_id
        and n.type = 'friend_milestone'
        and n.actor_id = new.actor_id
        and n.habit_id is not distinct from new.habit_id
        and n.goal_id is not distinct from new.goal_id
        and n.created_at > now() - interval '1 hour'
    );
  return null;
end;
$$;

-- When a check-in leaves exactly one person in a challenge still to do
-- today's, that person is told, once a day. Challenges counted by the week
-- have no single day to be last on, so they are left out.
create function private.checkins_last_one()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_challenge public.challenges;
  v_open integer;
  v_habit uuid;
  v_user uuid;
  v_timezone text;
  v_circle text;
begin
  if not new.completed or (tg_op = 'UPDATE' and old.completed) then
    return null;
  end if;

  select c.* into v_challenge
  from public.habits h
  join public.challenges c on c.id = h.challenge_id
  where h.id = new.habit_id;
  if not found
    or v_challenge.schedule_type = 'weekly'
    or v_challenge.ended_at is not null
    or new.local_date < v_challenge.start_date
    or new.local_date > coalesce(v_challenge.end_date, new.local_date)
  then
    return null;
  end if;

  select count(*), (array_agg(h.id))[1], (array_agg(h.owner_id))[1]
  into v_open, v_habit, v_user
  from public.habits h
  where h.challenge_id = v_challenge.id and private.habit_due_on(h.id, new.local_date);
  if v_open <> 1 then
    return null;
  end if;

  -- It has to be that day still where they live, and the first time today.
  select p.timezone into v_timezone from public.profiles p where p.id = v_user;
  if (now() at time zone v_timezone)::date <> new.local_date or exists (
    select 1 from public.notifications n
    where n.user_id = v_user
      and n.type = 'last_one_pending'
      and n.habit_id = v_habit
      and n.created_at > now() - interval '20 hours'
  ) then
    return null;
  end if;

  select c.name into v_circle from public.circles c where c.id = v_challenge.circle_id;
  perform private.notify(
    v_user, 'last_one_pending',
    'You are the last one today',
    v_challenge.emoji || ' ' || v_challenge.title
      || ': everyone else in ' || v_circle || ' has finished.',
    new.user_id, v_challenge.circle_id, v_habit,
    p_challenge_id => v_challenge.id
  );
  return null;
end;
$$;

create trigger checkins_last_one
after insert or update of completed on public.checkins
for each row execute function private.checkins_last_one();

-- ---------------------------------------------------------------------------
-- Live updates
-- ---------------------------------------------------------------------------

-- Joining and leaving change habits, which circles already hear about.
create function private.challenges_announce()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.announce('circle:' || old.circle_id, 'challenges');
  else
    perform private.announce('circle:' || new.circle_id, 'challenges');
  end if;
  return null;
end;
$$;

create trigger challenges_announce
after insert or update or delete on public.challenges
for each row execute function private.challenges_announce();

-- ---------------------------------------------------------------------------
-- Changes, as functions the app calls
-- ---------------------------------------------------------------------------

-- Starts a challenge in a circle. Whoever starts it takes part.
create function public.create_challenge(
  p_circle_id uuid,
  p_title text,
  p_emoji text,
  p_color text,
  p_kind text,
  p_target numeric,
  p_unit text,
  p_schedule_type text,
  p_weekdays smallint[],
  p_times_per_week smallint,
  p_start_date date,
  p_end_date date
)
returns public.challenges
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_today date;
  v_start date;
  v_challenge public.challenges;
begin
  perform private.assert_onboarded();
  if not private.is_circle_member(p_circle_id) then
    raise exception 'You can only start a challenge in a circle you are in.';
  end if;
  v_today := private.my_today();
  v_start := coalesce(p_start_date, v_today);
  if v_start < v_today then
    raise exception 'A challenge cannot start in the past.';
  end if;
  if v_start > v_today + 365 then
    raise exception 'A challenge has to start within a year.';
  end if;
  if p_end_date < v_start then
    raise exception 'The last day cannot be before the first.';
  end if;
  if p_end_date > v_start + 365 then
    raise exception 'A challenge can run for up to a year.';
  end if;
  if (
    select count(*) from public.challenges c
    where c.circle_id = p_circle_id and not private.challenge_is_over(c, v_today)
  ) >= 10 then
    raise exception 'A circle can run 10 challenges at a time. End one first.';
  end if;

  insert into public.challenges (
    circle_id, created_by, title, emoji, color, kind, target, unit,
    schedule_type, weekdays, times_per_week, start_date, end_date
  )
  values (
    p_circle_id, v_user, btrim(p_title), p_emoji, p_color, p_kind, p_target,
    nullif(btrim(p_unit), ''),
    p_schedule_type,
    (select array_agg(distinct d order by d) from unnest(p_weekdays) as d),
    p_times_per_week, v_start, p_end_date
  )
  returning * into v_challenge;

  perform private.add_challenge_habit(v_challenge, v_user, '{}');
  insert into public.feed_events (circle_id, actor_id, kind, challenge_id)
  values (p_circle_id, v_user, 'challenge_created', v_challenge.id);
  return v_challenge;
end;
$$;

-- Takes part in a challenge and returns the person's habit for it. Joining
-- twice returns the same habit.
create function public.join_challenge(p_challenge_id uuid, p_reminder_times time[] default '{}')
returns public.habits
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_challenge public.challenges;
  v_habit public.habits;
begin
  perform private.assert_onboarded();
  select c.* into v_challenge
  from public.challenges c
  where c.id = p_challenge_id and private.is_circle_member(c.circle_id);
  if not found then
    raise exception 'That challenge is not available.';
  end if;

  select h.* into v_habit
  from public.habits h
  where h.challenge_id = p_challenge_id and h.owner_id = v_user;
  if found then
    return v_habit;
  end if;
  if private.challenge_is_over(v_challenge, private.my_today()) then
    raise exception 'That challenge has ended.';
  end if;

  v_habit := private.add_challenge_habit(v_challenge, v_user, p_reminder_times);
  insert into public.feed_events (circle_id, actor_id, kind, challenge_id)
  values (v_challenge.circle_id, v_user, 'challenge_joined', v_challenge.id);
  return v_habit;
end;
$$;

-- Stops taking part while the challenge runs. The habit is archived with its
-- history and can be brought back as an ordinary habit.
create function public.leave_challenge(p_challenge_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_challenge public.challenges;
begin
  select c.* into v_challenge
  from public.challenges c
  join public.habits h on h.challenge_id = c.id
  where c.id = p_challenge_id and h.owner_id = v_user;
  if not found then
    raise exception 'You are not taking part in that challenge.';
  end if;
  if private.challenge_is_over(v_challenge, private.my_today()) then
    raise exception 'That challenge has ended.';
  end if;

  update public.habits
  set challenge_id = null, archived_at = coalesce(archived_at, now())
  where challenge_id = p_challenge_id and owner_id = v_user;
  delete from public.feed_events
  where challenge_id = p_challenge_id and actor_id = v_user and kind = 'challenge_joined';
end;
$$;

-- Renames a running challenge or moves its last day. What is done, how much
-- and how often are fixed once it starts, so everyone is measured alike.
create function public.update_challenge(
  p_challenge_id uuid,
  p_title text,
  p_emoji text,
  p_color text,
  p_end_date date
)
returns public.challenges
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_challenge public.challenges := private.my_challenge(p_challenge_id);
  v_today date := private.my_today();
begin
  if private.challenge_is_over(v_challenge, v_today) then
    raise exception 'That challenge has ended.';
  end if;
  if p_end_date < greatest(v_challenge.start_date, v_today) then
    raise exception 'The last day cannot be in the past or before the first day.';
  end if;
  if p_end_date > v_challenge.start_date + 365 then
    raise exception 'A challenge can run for up to a year.';
  end if;

  update public.challenges
  set title = btrim(p_title), emoji = p_emoji, color = p_color, end_date = p_end_date
  where id = p_challenge_id
  returning * into v_challenge;

  update public.habits
  set title = v_challenge.title, emoji = v_challenge.emoji, color = v_challenge.color
  where challenge_id = p_challenge_id
    and (title, emoji, color)
      is distinct from (v_challenge.title, v_challenge.emoji, v_challenge.color);
  return v_challenge;
end;
$$;

-- Stops a challenge now. Everyone keeps their habit, free to change it.
create function public.end_challenge(p_challenge_id uuid)
returns public.challenges
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_challenge public.challenges := private.my_challenge(p_challenge_id);
begin
  update public.challenges
  set ended_at = coalesce(ended_at, now())
  where id = p_challenge_id
  returning * into v_challenge;
  return v_challenge;
end;
$$;

-- Removes a challenge and its posts. Everyone keeps their habit.
create function public.delete_challenge(p_challenge_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.my_challenge(p_challenge_id);
  delete from public.challenges where id = p_challenge_id;
end;
$$;

-- While its challenge runs, a habit keeps the challenge's definition and
-- stays shared with the challenge's circle: only its reminders and any other
-- circles it is shared with can change.
create or replace function public.update_habit(
  p_habit_id uuid,
  p_title text,
  p_emoji text,
  p_color text,
  p_kind text,
  p_target numeric,
  p_unit text,
  p_schedule_type text,
  p_weekdays smallint[],
  p_times_per_week smallint,
  p_reminder_times time[],
  p_circle_ids uuid[]
)
returns public.habits
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_habit public.habits;
  v_challenge public.challenges;
  v_reminders time[] :=
    coalesce((select array_agg(distinct t order by t) from unnest(p_reminder_times) as t), '{}');
begin
  select c.* into v_challenge
  from public.habits h
  join public.challenges c on c.id = h.challenge_id
  where h.id = p_habit_id and h.owner_id = v_user;

  if found and not private.challenge_is_over(v_challenge, private.my_today()) then
    update public.habits
    set reminder_times = v_reminders
    where id = p_habit_id
    returning * into v_habit;

    perform private.set_habit_shares(
      v_habit.id, v_user,
      (
        select array_agg(distinct circle_id)
        from unnest(coalesce(p_circle_ids, '{}') || v_challenge.circle_id) as wanted (circle_id)
      )
    );
    return v_habit;
  end if;

  update public.habits
  set
    title = btrim(p_title),
    emoji = p_emoji,
    color = p_color,
    kind = p_kind,
    target = p_target,
    unit = nullif(btrim(p_unit), ''),
    schedule_type = p_schedule_type,
    weekdays = (select array_agg(distinct d order by d) from unnest(p_weekdays) as d),
    times_per_week = p_times_per_week,
    reminder_times = v_reminders
  where id = p_habit_id and owner_id = v_user
  returning * into v_habit;

  if not found then
    raise exception 'That habit is not yours to change.';
  end if;

  perform private.set_habit_shares(v_habit.id, v_user, p_circle_ids);
  return v_habit;
end;
$$;

-- An archived habit keeps its history but is no longer expected or shown as
-- due. Archiving the habit of a running challenge is leaving the challenge.
create or replace function public.set_habit_archived(p_habit_id uuid, p_archived boolean)
returns public.habits
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_habit public.habits;
  v_challenge public.challenges;
begin
  select c.* into v_challenge
  from public.habits h
  join public.challenges c on c.id = h.challenge_id
  where h.id = p_habit_id and h.owner_id = v_user;
  if found and p_archived and not private.challenge_is_over(v_challenge, private.my_today()) then
    perform public.leave_challenge(v_challenge.id);
  end if;

  update public.habits
  set archived_at = case when p_archived then coalesce(archived_at, now()) end
  where id = p_habit_id and owner_id = v_user
  returning * into v_habit;

  if not found then
    raise exception 'That habit is not yours to change.';
  end if;
  return v_habit;
end;
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------

revoke execute on all functions in schema private from public, anon;

revoke execute on function
  public.create_challenge(
    uuid, text, text, text, text, numeric, text, text, smallint[], smallint, date, date
  ),
  public.join_challenge(uuid, time[]),
  public.leave_challenge(uuid),
  public.update_challenge(uuid, text, text, text, date),
  public.end_challenge(uuid),
  public.delete_challenge(uuid)
from public, anon;

grant execute on function
  public.create_challenge(
    uuid, text, text, text, text, numeric, text, text, smallint[], smallint, date, date
  ),
  public.join_challenge(uuid, time[]),
  public.leave_challenge(uuid),
  public.update_challenge(uuid, text, text, text, date),
  public.end_challenge(uuid),
  public.delete_challenge(uuid)
to authenticated;
