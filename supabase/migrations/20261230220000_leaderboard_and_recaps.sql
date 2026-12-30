-- The weekly leaderboard and the Monday recap.
--
-- A circle's week runs Monday to Sunday. A member's score is the share of
-- what they planned that they did, over the habits they share with the
-- circle. While the week is running the board is worked out on request; on
-- Monday morning the week that just ended is frozen into a recap, which is
-- posted to the circle's feed.

-- ---------------------------------------------------------------------------
-- Standings
-- ---------------------------------------------------------------------------

-- Each member's week in a circle.
--
-- A habit counts from the day it began or was shared with the circle,
-- whichever is later, until it was archived. Days are the member's own: a
-- day counts as planned once it has gone by, or as soon as it is done, so an
-- open today never drags a score down. An N-per-week habit plans N days, less
-- if it joined late in the week; while there are days left, only the ones
-- that can no longer be made up count as missed.
--
-- Members with fewer than three planned days are not ranked. Ties go to
-- whoever checked in more, then to whoever got there first.
create function private.circle_standings(p_circle_id uuid, p_week_start date)
returns table (
  user_id uuid,
  scheduled integer,
  done integer,
  checkins integer,
  reached_at timestamptz,
  rank integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with members as (
    select m.user_id, p.timezone, (now() at time zone p.timezone)::date as today
    from public.circle_members m
    join public.profiles p on p.id = m.user_id
    where m.circle_id = p_circle_id
  ),
  spans as (
    select
      h.id as habit_id,
      h.owner_id,
      h.schedule_type,
      h.weekdays,
      h.times_per_week,
      mb.today,
      greatest(
        p_week_start, h.start_date, (s.created_at at time zone mb.timezone)::date
      ) as first_day,
      least(
        p_week_start + 6,
        coalesce((h.archived_at at time zone mb.timezone)::date - 1, p_week_start + 6)
      ) as last_day
    from public.habit_shares s
    join public.habits h on h.id = s.habit_id
    join members mb on mb.user_id = h.owner_id
    where s.circle_id = p_circle_id
  ),
  tallies as (
    select
      sp.*,
      (
        select count(*)
        from public.checkins c
        where c.habit_id = sp.habit_id
          and c.completed
          and c.local_date between sp.first_day and least(sp.last_day, sp.today)
      )::integer as completed,
      (
        select max(c.created_at)
        from public.checkins c
        where c.habit_id = sp.habit_id
          and c.completed
          and c.local_date between sp.first_day and least(sp.last_day, sp.today)
      ) as reached_at,
      -- Days of a daily or weekday habit that have gone by or are done.
      (
        select count(*)
        from generate_series(0, least(sp.last_day, sp.today) - sp.first_day) as i
        where (
            sp.schedule_type = 'daily'
            or extract(isodow from sp.first_day + i)::smallint = any (sp.weekdays)
          )
          and (
            sp.first_day + i < sp.today
            or exists (
              select 1 from public.checkins c
              where c.habit_id = sp.habit_id
                and c.local_date = sp.first_day + i
                and c.completed
            )
          )
      )::integer as days_due
    from spans sp
    where sp.first_day <= least(sp.last_day, sp.today)
  ),
  per_habit as (
    select
      t.owner_id,
      t.completed,
      t.reached_at,
      case
        when t.schedule_type = 'weekly' then least(t.completed, w.planned)
        else t.completed
      end as done,
      case
        -- What is done, or what can no longer be made up in the days left.
        when t.schedule_type = 'weekly' then greatest(
          least(t.completed, w.planned),
          w.planned - greatest(0, t.last_day - t.today + 1)
        )
        else t.days_due
      end as scheduled
    from tallies t
    cross join lateral (
      select least(t.times_per_week, t.last_day - t.first_day + 1) as planned
    ) w
  ),
  totals as (
    select
      mb.user_id,
      coalesce(sum(h.scheduled), 0)::integer as scheduled,
      coalesce(sum(h.done), 0)::integer as done,
      coalesce(sum(h.completed), 0)::integer as checkins,
      max(h.reached_at) as reached_at
    from members mb
    left join per_habit h on h.owner_id = mb.user_id
    group by mb.user_id
  )
  select
    t.user_id, t.scheduled, t.done, t.checkins, t.reached_at,
    case
      when t.scheduled >= 3 then (
        rank() over (
          partition by t.scheduled >= 3
          order by
            t.done::numeric / greatest(t.scheduled, 1) desc,
            t.checkins desc,
            t.reached_at asc nulls last
        )
      )::integer
    end as rank
  from totals t;
$$;

-- The running week of one of the signed-in person's circles. Nothing for
-- anyone else.
create function public.circle_leaderboard(p_circle_id uuid)
returns table (
  user_id uuid,
  scheduled integer,
  done integer,
  checkins integer,
  rank integer,
  week_start date
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.user_id, s.scheduled, s.done, s.checkins, s.rank, w.week_start
  from public.circles c
  cross join lateral (
    select private.week_start((now() at time zone c.timezone)::date) as week_start
  ) w
  cross join lateral private.circle_standings(c.id, w.week_start) s
  where c.id = p_circle_id and private.is_circle_member(c.id);
$$;

-- ---------------------------------------------------------------------------
-- Recaps
-- ---------------------------------------------------------------------------

create table public.weekly_recaps (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles (id) on delete cascade,
  -- The Monday the week began.
  week_start date not null check (extract(isodow from week_start) = 1),
  -- The week as it stood when it was frozen:
  --   standings        [{user_id, scheduled, done, checkins, rank}], best first
  --   longest_streak   {user_id, emoji, title, streak, unit} or null
  --   most_improved    {user_id, from, to} in percent, or null
  --   most_supportive  {user_id, count} or null
  --   needs_push       [user_id], at most three
  data jsonb not null,
  created_at timestamptz not null default now(),
  unique (circle_id, week_start)
);

comment on table public.weekly_recaps is 'Frozen weekly results per circle.';

alter table public.weekly_recaps enable row level security;

create policy "Members read their circles' recaps"
on public.weekly_recaps for select to authenticated
using (circle_id in (select private.my_circle_ids()));

grant select on public.weekly_recaps to authenticated;

-- A recap is a post by nobody in particular.
alter table public.feed_events
  add column recap_id uuid references public.weekly_recaps (id) on delete cascade,
  alter column actor_id drop not null,
  drop constraint feed_events_kind_check,
  add constraint feed_events_kind_check check (
    kind in (
      'checkin', 'streak_milestone', 'streak_ended', 'member_joined',
      'goal_progress', 'goal_achieved', 'challenge_created', 'challenge_joined',
      'level_up', 'weekly_recap'
    )
  ),
  add constraint feed_events_recap check (
    (kind = 'weekly_recap') = (recap_id is not null)
    and (kind = 'weekly_recap') = (actor_id is null)
  );

create index feed_events_recap_id_idx on public.feed_events (recap_id);

-- 1st, 2nd, 3rd, 4th...
create function private.ordinal(p_number integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select p_number || case
    when p_number % 100 between 11 and 13 then 'th'
    when p_number % 10 = 1 then 'st'
    when p_number % 10 = 2 then 'nd'
    when p_number % 10 = 3 then 'rd'
    else 'th'
  end;
$$;

-- Works out a circle's recap for the week that began on `p_week_start`.
create function private.build_recap(p_circle_id uuid, p_week_start date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_timezone text;
  v_from timestamptz;
  v_to timestamptz;
  v_standings jsonb;
  v_previous jsonb;
  v_streak jsonb;
  v_improved jsonb;
  v_supportive jsonb;
  v_push jsonb;
begin
  select c.timezone into v_timezone from public.circles c where c.id = p_circle_id;
  v_from := p_week_start::timestamp at time zone v_timezone;
  v_to := (p_week_start + 7)::timestamp at time zone v_timezone;

  -- Whoever joined after the week was over had no part in it.
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'user_id', s.user_id, 'scheduled', s.scheduled, 'done', s.done,
        'checkins', s.checkins, 'rank', s.rank
      )
      order by s.rank nulls last, s.scheduled desc, s.user_id
    ),
    '[]'::jsonb
  )
  into v_standings
  from private.circle_standings(p_circle_id, p_week_start) s
  join public.circle_members m on m.circle_id = p_circle_id and m.user_id = s.user_id
  where m.joined_at < v_to;

  -- The longest run that is still going and worth a mention: three days or
  -- two weeks at least. Weeks are compared as seven days.
  select jsonb_build_object(
    'user_id', h.owner_id, 'emoji', h.emoji, 'title', h.title, 'streak', st.current_streak,
    'unit', case when h.schedule_type = 'weekly' then 'week' else 'day' end
  )
  into v_streak
  from public.habit_shares s
  join public.habits h on h.id = s.habit_id
  join public.habit_stats st on st.habit_id = h.id
  join public.profiles p on p.id = h.owner_id
  join public.circle_members m on m.circle_id = s.circle_id and m.user_id = h.owner_id
  where s.circle_id = p_circle_id
    and m.joined_at < v_to
    and h.archived_at is null
    and st.streak_end is not null
    and st.current_streak >= case when h.schedule_type = 'weekly' then 2 else 3 end
    and case
      when h.schedule_type = 'weekly' then
        st.streak_end >= private.week_start((now() at time zone p.timezone)::date) - 7
      else
        private.streak_last_chance(h.schedule_type, h.weekdays, st.streak_end)
          >= (now() at time zone p.timezone)::date
    end
  order by
    st.current_streak * (case when h.schedule_type = 'weekly' then 7 else 1 end) desc,
    st.streak_end desc,
    h.id
  limit 1;

  -- Whoever's score rose the most since the week before.
  select r.data -> 'standings' into v_previous
  from public.weekly_recaps r
  where r.circle_id = p_circle_id and r.week_start = p_week_start - 7;

  select jsonb_build_object('user_id', this.user_id, 'from', last.percent, 'to', this.percent)
  into v_improved
  from (
    select
      s ->> 'user_id' as user_id,
      round(100.0 * (s ->> 'done')::integer / (s ->> 'scheduled')::integer)::integer as percent
    from jsonb_array_elements(v_standings) as s
    where s ->> 'rank' is not null
  ) this
  join (
    select
      s ->> 'user_id' as user_id,
      round(100.0 * (s ->> 'done')::integer / (s ->> 'scheduled')::integer)::integer as percent
    from jsonb_array_elements(coalesce(v_previous, '[]'::jsonb)) as s
    where s ->> 'rank' is not null
  ) last using (user_id)
  where this.percent > last.percent
  order by this.percent - last.percent desc, this.percent desc, this.user_id
  limit 1;

  -- Whoever gave the most reactions, comments and nudges.
  select jsonb_build_object('user_id', g.user_id, 'count', g.given)
  into v_supportive
  from (
    select a.user_id, count(*)::integer as given
    from (
      select r.user_id
      from public.reactions r
      join public.feed_events e on e.id = r.event_id
      where e.circle_id = p_circle_id
        and e.actor_id is distinct from r.user_id
        and r.created_at >= v_from and r.created_at < v_to
      union all
      select c.user_id
      from public.comments c
      join public.feed_events e on e.id = c.event_id
      where e.circle_id = p_circle_id
        and e.actor_id is distinct from c.user_id
        and c.created_at >= v_from and c.created_at < v_to
      union all
      select n.sender_id
      from public.nudges n
      where n.circle_id = p_circle_id
        and n.created_at >= v_from and n.created_at < v_to
    ) a
    join public.circle_members m on m.circle_id = p_circle_id and m.user_id = a.user_id
    group by a.user_id
  ) g
  order by g.given desc, g.user_id
  limit 1;

  -- Ranked members who did less than half of what they planned, lowest first.
  select coalesce(jsonb_agg(low.user_id order by low.share, low.place), '[]'::jsonb)
  into v_push
  from (
    select
      s -> 'user_id' as user_id,
      place,
      (s ->> 'done')::numeric / (s ->> 'scheduled')::numeric as share
    from jsonb_array_elements(v_standings) with ordinality as t (s, place)
    where s ->> 'rank' is not null
      and 2 * (s ->> 'done')::integer < (s ->> 'scheduled')::integer
    order by share, place
    limit 3
  ) low;

  return jsonb_build_object(
    'standings', v_standings,
    'longest_streak', v_streak,
    'most_improved', v_improved,
    'most_supportive', v_supportive,
    'needs_push', v_push
  );
end;
$$;

-- Freezes a circle's week, posts it to the feed and tells the members.
-- Returns whether it posted: a week is frozen once, and one in which nobody
-- planned anything is recorded without a post.
create function private.post_recap(p_circle_id uuid, p_week_start date)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_data jsonb;
  v_recap uuid;
  v_event uuid;
  v_name text;
  v_ranked integer;
begin
  v_data := private.build_recap(p_circle_id, p_week_start);

  insert into public.weekly_recaps (circle_id, week_start, data)
  values (p_circle_id, p_week_start, v_data)
  on conflict (circle_id, week_start) do nothing
  returning id into v_recap;
  if v_recap is null then
    return false;
  end if;

  if not exists (
    select 1 from jsonb_array_elements(v_data -> 'standings') as s
    where (s ->> 'scheduled')::integer > 0
  ) then
    return false;
  end if;

  insert into public.feed_events (circle_id, actor_id, kind, recap_id)
  values (p_circle_id, null, 'weekly_recap', v_recap)
  returning id into v_event;

  select c.name into v_name from public.circles c where c.id = p_circle_id;
  select count(*) into v_ranked
  from jsonb_array_elements(v_data -> 'standings') as s
  where s ->> 'rank' is not null;

  perform private.notify(
    (s ->> 'user_id')::uuid, 'weekly_recap',
    'Last week in ' || v_name,
    case
      when s ->> 'rank' is null then 'The weekly recap is in. See how everyone did.'
      when v_ranked = 1 then 'You did ' || p.percent || '% of what you planned.'
      when (s ->> 'rank')::integer = 1 then
        'You came 1st with ' || p.percent || '%. See how everyone did.'
      else
        'You did ' || p.percent || '% and came '
          || private.ordinal((s ->> 'rank')::integer) || ' of ' || v_ranked || '.'
    end,
    null, p_circle_id, null, v_event
  )
  from jsonb_array_elements(v_data -> 'standings') as s
  cross join lateral (
    select round(
      100.0 * (s ->> 'done')::integer / greatest((s ->> 'scheduled')::integer, 1)
    )::integer as percent
  ) p;

  return true;
end;
$$;

-- Posts the recap of every circle whose Monday 08:00 has come, and returns
-- how many it posted. A circle that was missed is caught up later in the week.
-- Its first recap is for the first week that ended after it was created.
-- `p_circle_id` narrows the run to one circle.
create function private.generate_recaps(
  p_now timestamptz default now(),
  p_circle_id uuid default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_posted integer := 0;
  v_circle record;
begin
  for v_circle in
    select c.id, w.monday - 7 as week_start
    from public.circles c
    cross join lateral (
      select private.week_start((p_now at time zone c.timezone)::date) as monday
    ) w
    where (p_circle_id is null or c.id = p_circle_id)
      and (p_now at time zone c.timezone) >= w.monday + time '08:00'
      and (c.created_at at time zone c.timezone)::date < w.monday
      and not exists (
        select 1 from public.weekly_recaps r
        where r.circle_id = c.id and r.week_start = w.monday - 7
      )
  loop
    -- One circle's trouble does not hold up the others.
    begin
      if private.post_recap(v_circle.id, v_circle.week_start) then
        v_posted := v_posted + 1;
      end if;
    exception when others then
      raise warning 'Recap for circle % failed: %', v_circle.id, sqlerrm;
    end;
  end loop;
  return v_posted;
end;
$$;

-- Every quarter of an hour, since timezones are not all whole hours apart.
select cron.schedule('generate-recaps', '*/15 * * * *', $$select private.generate_recaps()$$);

-- ---------------------------------------------------------------------------
-- Leaving a circle takes a person out of its recaps
-- ---------------------------------------------------------------------------

create function private.recap_without(p_data jsonb, p_user_id uuid)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select p_data || jsonb_build_object(
    'standings', coalesce((
      select jsonb_agg(s order by place)
      from jsonb_array_elements(p_data -> 'standings') with ordinality as t (s, place)
      where s ->> 'user_id' <> p_user_id::text
    ), '[]'::jsonb),
    'needs_push', coalesce((
      select jsonb_agg(u order by place)
      from jsonb_array_elements(p_data -> 'needs_push') with ordinality as t (u, place)
      where u #>> '{}' <> p_user_id::text
    ), '[]'::jsonb),
    'longest_streak', case
      when p_data -> 'longest_streak' ->> 'user_id' = p_user_id::text then null
      else p_data -> 'longest_streak'
    end,
    'most_improved', case
      when p_data -> 'most_improved' ->> 'user_id' = p_user_id::text then null
      else p_data -> 'most_improved'
    end,
    'most_supportive', case
      when p_data -> 'most_supportive' ->> 'user_id' = p_user_id::text then null
      else p_data -> 'most_supportive'
    end
  );
$$;

create function private.circle_members_leave_recaps()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.weekly_recaps r
  set data = private.recap_without(r.data, old.user_id)
  where r.circle_id = old.circle_id;
  return null;
end;
$$;

create trigger circle_members_leave_recaps
after delete on public.circle_members
for each row execute function private.circle_members_leave_recaps();

-- ---------------------------------------------------------------------------
-- Responses to a post that is nobody's
-- ---------------------------------------------------------------------------

-- A recap can be reacted to and commented on like any post; there is just
-- nobody to tell.
create or replace function private.comments_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.feed_events;
begin
  select * into v_event from public.feed_events e where e.id = new.event_id;
  if v_event.actor_id is null or v_event.actor_id = new.user_id then
    return null;
  end if;

  perform private.notify(
    v_event.actor_id, 'comment',
    (select p.display_name from public.profiles p where p.id = new.user_id) || ' commented',
    coalesce(private.event_subject(v_event) || ': ', '') || case
      when char_length(new.body) > 140 then left(new.body, 139) || '…'
      else new.body
    end,
    new.user_id, v_event.circle_id, v_event.habit_id, v_event.id,
    p_goal_id => v_event.goal_id
  );
  return null;
end;
$$;

create or replace function private.reactions_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.feed_events;
begin
  select * into v_event from public.feed_events e where e.id = new.event_id;
  if v_event.actor_id is null or v_event.actor_id = new.user_id or exists (
    select 1 from public.notifications n
    where n.event_id = new.event_id
      and n.type = 'reaction'
      and n.actor_id = new.user_id
      and n.user_id = v_event.actor_id
  ) then
    return null;
  end if;

  perform private.notify(
    v_event.actor_id, 'reaction',
    (select p.display_name from public.profiles p where p.id = new.user_id)
      || ' reacted ' || new.emoji,
    coalesce(private.event_label(v_event), 'Your post'),
    new.user_id, v_event.circle_id, v_event.habit_id, v_event.id,
    p_goal_id => v_event.goal_id
  );
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------

revoke execute on all functions in schema private from public, anon;
revoke execute on function public.circle_leaderboard(uuid) from public, anon;
grant execute on function public.circle_leaderboard(uuid) to authenticated;
