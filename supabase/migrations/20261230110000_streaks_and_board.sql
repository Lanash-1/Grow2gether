-- Streaks, and live updates for the circle board.
-- Every habit has one row of running totals, rebuilt from its check-ins
-- whenever they or the habit's schedule change. Circles a habit is shared
-- with are told when it or its check-ins change, so their boards stay fresh.

create table public.habit_stats (
  habit_id uuid primary key references public.habits (id) on delete cascade,
  -- Length of the most recent run of completed scheduled days, or of weeks in
  -- which an N-per-week habit met its target. The run may have ended since:
  -- whether it is still alive depends on today's date, which readers work out.
  current_streak integer not null default 0 check (current_streak >= 0),
  -- Last day of that run. For N-per-week habits, the Monday of its last week.
  streak_end date,
  best_streak integer not null default 0 check (best_streak >= 0),
  total_completions integer not null default 0 check (total_completions >= 0),
  last_completed_date date,
  updated_at timestamptz not null default now()
);

comment on table public.habit_stats is
  'Streaks and totals per habit, derived from its check-ins.';

alter table public.habit_stats enable row level security;

create policy "People read stats of habits they can see"
on public.habit_stats for select to authenticated
using (habit_id in (select private.visible_habit_ids()));

grant select on public.habit_stats to authenticated;

-- ---------------------------------------------------------------------------
-- Keeping the stats current
-- ---------------------------------------------------------------------------

-- The Monday on or before a date.
create function private.week_start(p_date date)
returns date
language sql
immutable
set search_path = ''
as $$
  select p_date - (extract(isodow from p_date)::integer - 1);
$$;

-- Rebuilds one habit's stats from its check-ins.
--
-- A streak counts consecutive units that were completed. For daily and
-- weekday habits a unit is a scheduled day, so days off never break a streak.
-- For N-per-week habits a unit is a Monday-to-Sunday week, completed when it
-- holds at least N completed check-ins.
create function private.recompute_habit_stats(p_habit_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_habit public.habits;
  v_first date;
  v_last date;
  v_total integer;
  v_current integer := 0;
  v_end date;
  v_best integer := 0;
begin
  select * into v_habit from public.habits where id = p_habit_id;
  if not found then
    return;
  end if;

  select min(local_date), max(local_date), count(*)
  into v_first, v_last, v_total
  from public.checkins
  where habit_id = p_habit_id and completed;

  if v_last is not null then
    v_first := least(v_first, v_habit.start_date);

    with units as (
      select
        v_first + n as unit,
        exists (
          select 1 from public.checkins c
          where c.habit_id = p_habit_id and c.completed and c.local_date = v_first + n
        ) as done
      from generate_series(0, v_last - v_first) as n
      where v_habit.schedule_type <> 'weekly'
        and (
          v_habit.schedule_type = 'daily'
          or extract(isodow from v_first + n)::smallint = any (v_habit.weekdays)
        )
      union all
      select
        monday as unit,
        (
          select count(*) from public.checkins c
          where c.habit_id = p_habit_id and c.completed
            and c.local_date >= monday and c.local_date < monday + 7
        ) >= v_habit.times_per_week as done
      from (
        select private.week_start(v_first) + 7 * n as monday
        from generate_series(0, (private.week_start(v_last) - private.week_start(v_first)) / 7) as n
      ) as weeks
      where v_habit.schedule_type = 'weekly'
    ),
    -- Each missed unit starts a new island; completed units in one island form a run.
    islands as (
      select unit, done, count(*) filter (where not done) over (order by unit) as island
      from units
    ),
    runs as (
      select count(*)::integer as length, max(unit) as ends
      from islands
      where done
      group by island
    )
    select
      coalesce(max(length), 0),
      coalesce((select length from runs order by ends desc limit 1), 0),
      (select ends from runs order by ends desc limit 1)
    into v_best, v_current, v_end
    from runs;
  end if;

  insert into public.habit_stats as s (
    habit_id, current_streak, streak_end, best_streak, total_completions, last_completed_date
  )
  values (p_habit_id, v_current, v_end, v_best, coalesce(v_total, 0), v_last)
  on conflict (habit_id) do update
  set
    current_streak = excluded.current_streak,
    streak_end = excluded.streak_end,
    best_streak = excluded.best_streak,
    total_completions = excluded.total_completions,
    last_completed_date = excluded.last_completed_date,
    updated_at = now();
end;
$$;

create function private.checkins_refresh_stats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.recompute_habit_stats(old.habit_id);
  else
    perform private.recompute_habit_stats(new.habit_id);
  end if;
  return null;
end;
$$;

create trigger checkins_refresh_stats
after insert or delete or update of completed, local_date on public.checkins
for each row execute function private.checkins_refresh_stats();

create function private.habits_refresh_stats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.recompute_habit_stats(new.id);
  return null;
end;
$$;

-- A new habit starts with a row of zeros.
create trigger habits_create_stats
after insert on public.habits
for each row execute function private.habits_refresh_stats();

-- A change of schedule changes which days count.
create trigger habits_reschedule_stats
after update of schedule_type, weekdays, times_per_week, start_date on public.habits
for each row
when (
  old.schedule_type is distinct from new.schedule_type
  or old.weekdays is distinct from new.weekdays
  or old.times_per_week is distinct from new.times_per_week
  or old.start_date is distinct from new.start_date
)
execute function private.habits_refresh_stats();

-- Habits that existed before this table did.
select private.recompute_habit_stats(id) from public.habits;

-- ---------------------------------------------------------------------------
-- Live updates for circles
-- ---------------------------------------------------------------------------

-- A habit's owner hears about every change on their own topic; each circle
-- the habit is shared with hears about it on the circle's topic.

create or replace function private.habits_announce()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.announce('user:' || new.owner_id, 'habits');
  perform private.announce('circle:' || s.circle_id, 'habits')
  from public.habit_shares s
  where s.habit_id = new.id;
  return null;
end;
$$;

create or replace function private.checkins_announce()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.checkins;
begin
  if tg_op = 'DELETE' then
    v_row := old;
  else
    v_row := new;
  end if;
  perform private.announce('user:' || v_row.user_id, 'checkins');
  perform private.announce('circle:' || s.circle_id, 'checkins')
  from public.habit_shares s
  where s.habit_id = v_row.habit_id;
  return null;
end;
$$;

-- Sharing or unsharing a habit changes what a circle's board shows.
create function private.habit_shares_announce()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.habit_shares;
begin
  if tg_op = 'DELETE' then
    v_row := old;
  else
    v_row := new;
  end if;
  perform private.announce('circle:' || v_row.circle_id, 'habits');
  return null;
end;
$$;

create trigger habit_shares_announce
after insert or delete on public.habit_shares
for each row execute function private.habit_shares_announce();

revoke execute on all functions in schema private from public, anon;
