-- Streak endings in the feed. A streak ends when time passes, not when
-- someone does something, so an hourly job looks for streaks that are over.

create extension if not exists pg_cron with schema pg_catalog;

alter table public.habit_stats
  add column end_handled_for date;

comment on column public.habit_stats.end_handled_for is
  'The streak_end of the run whose ending has been dealt with, so it is posted at most once.';

-- The last day on which a run ending on `p_streak_end` could still have been
-- carried on: the first scheduled day after it, or for N-per-week habits the
-- Sunday of the week after its last week (`p_streak_end` is that week's Monday).
create function private.streak_last_chance(
  p_schedule_type text,
  p_weekdays smallint[],
  p_streak_end date
)
returns date
language sql
immutable
set search_path = ''
as $$
  select case
    when p_schedule_type = 'weekly' then p_streak_end + 13
    else (
      select min(p_streak_end + i)
      from generate_series(1, 7) as i
      where p_schedule_type = 'daily'
        or extract(isodow from p_streak_end + i)::smallint = any (p_weekdays)
    )
  end;
$$;

-- Posts "streak ended" for runs that can no longer be saved, and returns how
-- many posts it made.
--
-- Check-ins can be added late for yesterday only, so a run is over for good
-- once its last chance is at least two days back in its owner's timezone.
--
-- Only runs of three or more are news, and only while the ending is fresh; a
-- habit restored from the archive does not announce an ending from long ago.
create function private.post_ended_streaks()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_posted integer;
begin
  with candidates as (
    select
      s.habit_id,
      h.owner_id,
      s.current_streak,
      s.streak_end,
      (now() at time zone p.timezone)::date as today,
      private.streak_last_chance(h.schedule_type, h.weekdays, s.streak_end) as last_chance
    from public.habit_stats s
    join public.habits h on h.id = s.habit_id
    join public.profiles p on p.id = h.owner_id
    where h.archived_at is null
      and s.current_streak > 0
      and s.streak_end is not null
      and s.end_handled_for is distinct from s.streak_end
  ),
  ended as (
    update public.habit_stats s
    set end_handled_for = c.streak_end
    from candidates c
    where s.habit_id = c.habit_id and c.last_chance <= c.today - 2
    returning c.habit_id, c.owner_id, c.current_streak, c.last_chance, c.today
  ),
  posted as (
    insert into public.feed_events (circle_id, actor_id, kind, habit_id, data)
    select
      sh.circle_id, e.owner_id, 'streak_ended', e.habit_id,
      jsonb_build_object('streak', e.current_streak)
    from ended e
    join public.habit_shares sh on sh.habit_id = e.habit_id
    where e.current_streak >= 3 and e.last_chance >= e.today - 4
    returning 1
  )
  select count(*) into v_posted from posted;
  return v_posted;
end;
$$;

revoke execute on function private.streak_last_chance(text, smallint[], date)
from public, anon, authenticated;
revoke execute on function private.post_ended_streaks() from public, anon, authenticated;

-- Every hour, a few minutes past, so each timezone is looked at soon after
-- its midnight.
select cron.schedule(
  'post-ended-streaks',
  '7 * * * *',
  $$select private.post_ended_streaks()$$
);
