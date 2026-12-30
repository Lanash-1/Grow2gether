-- Automatic notifications.
--
-- Alerts about a person's own habits (reminders, the end-of-day summary and
-- streaks at risk) come from a job that runs every minute and looks for times
-- that have just passed in each person's timezone.
--
-- News about other people (reactions, comments, joins and streak milestones)
-- comes from triggers on what those people do.

-- ---------------------------------------------------------------------------
-- One call to the dispatcher per transaction
-- ---------------------------------------------------------------------------

-- A join or a milestone notifies a whole circle, one insert per member. The
-- dispatcher drains everything waiting, so asking it once is enough.
create or replace function private.kick_dispatcher()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_key text;
begin
  if current_setting('grow2gether.kicked', true) = 'yes' then
    return;
  end if;
  select value into v_url from private.app_config where key = 'dispatch_url';
  select value into v_key from private.app_config where key = 'publishable_key';
  if v_url is null or v_key is null then
    return;
  end if;
  perform net.http_post(
    url => v_url,
    body => '{}'::jsonb,
    headers => jsonb_build_object('Content-Type', 'application/json', 'apikey', v_key),
    timeout_milliseconds => 20000
  );
  -- Forgotten when the transaction ends.
  perform set_config('grow2gether.kicked', 'yes', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Wording
-- ---------------------------------------------------------------------------

-- "A", "A and B", "A, B and C", then "A, B, C and 2 more".
create function private.list_of(p_items text[])
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when coalesce(cardinality(p_items), 0) = 0 then ''
    when cardinality(p_items) = 1 then p_items[1]
    when cardinality(p_items) <= 3 then
      array_to_string(p_items[1 : cardinality(p_items) - 1], ', ')
      || ' and ' || p_items[cardinality(p_items)]
    else
      array_to_string(p_items[1:3], ', ') || ' and ' || (cardinality(p_items) - 3) || ' more'
  end;
$$;

-- What a post in the feed is, said to the person it is about.
create function private.event_label(p_event public.feed_events)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_event.kind = 'member_joined' then
      'You joined ' || (select c.name from public.circles c where c.id = p_event.circle_id)
    else (
      select h.emoji || ' ' || h.title || case p_event.kind
        when 'streak_milestone' then
          ': ' || (p_event.data ->> 'streak')
          || case when h.schedule_type = 'weekly' then '-week streak' else '-day streak' end
        when 'streak_ended' then ': streak ended'
        else ''
      end
      from public.habits h
      where h.id = p_event.habit_id
    )
  end;
$$;

-- ---------------------------------------------------------------------------
-- Habits that need today
-- ---------------------------------------------------------------------------

-- Whether `p_date` cannot be skipped: the habit is open that day and, for
-- N-per-week habits, every day left in the week is needed to reach the target.
-- An N-per-week habit with days to spare is open but not yet pressing.
create function private.habit_needed_on(p_habit_id uuid, p_date date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.habit_due_on(p_habit_id, p_date) and coalesce((
    select
      h.schedule_type <> 'weekly'
      or h.times_per_week - (
        select count(*) from public.checkins c
        where c.habit_id = h.id
          and c.completed
          and c.local_date between private.week_start(p_date) and private.week_start(p_date) + 6
      ) >= 8 - extract(isodow from p_date)::integer
    from public.habits h
    where h.id = p_habit_id
  ), false);
$$;

-- ---------------------------------------------------------------------------
-- Alerts about a person's own habits
-- ---------------------------------------------------------------------------

-- Sends the alerts whose moment fell after `p_from` and up to `p_to`, and
-- returns how many it wrote. A moment is a time of day in the person's own
-- timezone: a habit's reminder times, their end-of-day time, and 22:00 for
-- streaks at risk. `p_user_id` narrows the run to one person.
--
-- Each alert is about what is still open at that moment, so a habit already
-- done sends nothing.
create function private.send_due_alerts(
  p_from timestamptz,
  p_to timestamptz,
  p_user_id uuid default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sent integer := 0;
  v_row record;
  v_ids uuid[];
  v_labels text[];
  v_streak integer;
  v_unit text;
begin
  -- Reminders: one per habit, even if two of its times fall in the same run.
  -- The window may reach back over midnight, so yesterday is looked at too.
  for v_row in
    select distinct h.id, h.owner_id, h.emoji, h.title
    from public.habits h
    join public.profiles p on p.id = h.owner_id
    cross join lateral (
      select (p_to at time zone p.timezone)::date - i as day from generate_series(0, 1) as i
    ) d
    cross join lateral unnest(h.reminder_times) as r (at)
    where h.archived_at is null
      and (p_user_id is null or h.owner_id = p_user_id)
      and (d.day + r.at) at time zone p.timezone > p_from
      and (d.day + r.at) at time zone p.timezone <= p_to
      and private.habit_due_on(h.id, d.day)
  loop
    if private.notify(
      v_row.owner_id, 'reminder',
      v_row.emoji || ' ' || v_row.title,
      'Still open today. Check in when it is done.',
      p_habit_id => v_row.id
    ) is not null then
      v_sent := v_sent + 1;
    end if;
  end loop;

  -- End of day: one message listing what still needs today.
  for v_row in
    select s.user_id, d.day
    from public.user_settings s
    join public.profiles p on p.id = s.user_id
    cross join lateral (
      select (p_to at time zone p.timezone)::date - i as day from generate_series(0, 1) as i
    ) d
    where (p_user_id is null or s.user_id = p_user_id)
      and not ('end_of_day' = any (s.muted_types))
      and (d.day + s.end_of_day_time) at time zone p.timezone > p_from
      and (d.day + s.end_of_day_time) at time zone p.timezone <= p_to
      -- Once a day, even if the person moves the time or changes timezone.
      and not exists (
        select 1 from public.notifications n
        where n.user_id = s.user_id
          and n.type = 'end_of_day'
          and n.created_at > now() - interval '12 hours'
      )
  loop
    select array_agg(h.id order by h.created_at), array_agg(h.emoji || ' ' || h.title order by h.created_at)
    into v_ids, v_labels
    from public.habits h
    where h.owner_id = v_row.user_id and private.habit_needed_on(h.id, v_row.day);

    if v_ids is not null then
      if private.notify(
        v_row.user_id, 'end_of_day',
        case
          when cardinality(v_ids) = 1 then '1 habit still open today'
          else cardinality(v_ids) || ' habits still open today'
        end,
        private.list_of(v_labels),
        p_habit_id => case when cardinality(v_ids) = 1 then v_ids[1] end
      ) is not null then
        v_sent := v_sent + 1;
      end if;
    end if;
  end loop;

  -- Streaks at risk: runs of three or more that end unless today is done.
  for v_row in
    select s.user_id, d.day
    from public.user_settings s
    join public.profiles p on p.id = s.user_id
    cross join lateral (
      select (p_to at time zone p.timezone)::date - i as day from generate_series(0, 1) as i
    ) d
    where (p_user_id is null or s.user_id = p_user_id)
      and not ('streak_at_risk' = any (s.muted_types))
      and (d.day + time '22:00') at time zone p.timezone > p_from
      and (d.day + time '22:00') at time zone p.timezone <= p_to
      and not exists (
        select 1 from public.notifications n
        where n.user_id = s.user_id
          and n.type = 'streak_at_risk'
          and n.created_at > now() - interval '12 hours'
      )
  loop
    select
      array_agg(h.id order by st.current_streak desc, h.created_at),
      array_agg(h.emoji || ' ' || h.title order by st.current_streak desc, h.created_at),
      max(st.current_streak),
      (array_agg(
        case when h.schedule_type = 'weekly' then 'week' else 'day' end
        order by st.current_streak desc, h.created_at
      ))[1]
    into v_ids, v_labels, v_streak, v_unit
    from public.habits h
    join public.habit_stats st on st.habit_id = h.id
    where h.owner_id = v_row.user_id
      and st.current_streak >= 3
      -- The run is still alive.
      and v_row.day <= private.streak_last_chance(h.schedule_type, h.weekdays, st.streak_end)
      and private.habit_needed_on(h.id, v_row.day);

    if v_ids is not null then
      if private.notify(
        v_row.user_id, 'streak_at_risk',
        case
          when cardinality(v_ids) = 1 then v_streak || '-' || v_unit || ' streak at risk'
          else cardinality(v_ids) || ' streaks at risk'
        end,
        case
          when cardinality(v_ids) = 1 then v_labels[1] || ' is still open today.'
          else 'Still open today: ' || private.list_of(v_labels)
        end,
        p_habit_id => case when cardinality(v_ids) = 1 then v_ids[1] end
      ) is not null then
        v_sent := v_sent + 1;
      end if;
    end if;
  end loop;

  return v_sent;
end;
$$;

-- How far each repeating job has got.
create table private.job_state (
  job text primary key,
  ran_until timestamptz not null
);

comment on table private.job_state is 'The moment up to which each repeating job has done its work.';

alter table private.job_state enable row level security;

-- Sends the alerts that have come due since the last run. After an outage it
-- reaches back at most fifteen minutes: an older reminder is no longer one.
create function private.run_due_alerts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_to timestamptz := now();
  v_from timestamptz;
begin
  select ran_until into v_from from private.job_state where job = 'due-alerts' for update;
  if not found then
    v_from := v_to - interval '1 minute';
    insert into private.job_state (job, ran_until) values ('due-alerts', v_to);
  else
    update private.job_state set ran_until = v_to where job = 'due-alerts';
  end if;
  return private.send_due_alerts(greatest(v_from, v_to - interval '15 minutes'), v_to);
end;
$$;

-- ---------------------------------------------------------------------------
-- News about other people
-- ---------------------------------------------------------------------------

-- A reaction tells the person whose post it is on: once per person per post,
-- however often the reaction is changed or taken back and given again.
create function private.reactions_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.feed_events;
begin
  select * into v_event from public.feed_events e where e.id = new.event_id;
  if v_event.actor_id = new.user_id or exists (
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
    new.user_id, v_event.circle_id, v_event.habit_id, v_event.id
  );
  return null;
end;
$$;

create trigger reactions_notify
after insert on public.reactions
for each row execute function private.reactions_notify();

-- A comment tells the person whose post it is on.
create function private.comments_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.feed_events;
begin
  select * into v_event from public.feed_events e where e.id = new.event_id;
  if v_event.actor_id = new.user_id then
    return null;
  end if;

  perform private.notify(
    v_event.actor_id, 'comment',
    (select p.display_name from public.profiles p where p.id = new.user_id) || ' commented',
    coalesce(
      (select h.emoji || ' ' || h.title || ': ' from public.habits h where h.id = v_event.habit_id),
      ''
    ) || case
      when char_length(new.body) > 140 then left(new.body, 139) || '…'
      else new.body
    end,
    new.user_id, v_event.circle_id, v_event.habit_id, v_event.id
  );
  return null;
end;
$$;

create trigger comments_notify
after insert on public.comments
for each row execute function private.comments_notify();

-- Someone joining, or reaching a streak milestone, tells the rest of the circle.
create function private.feed_events_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_circle text;
  v_habit text;
  v_unit text;
begin
  if new.kind not in ('member_joined', 'streak_milestone') then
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

  select
    h.emoji || ' ' || h.title,
    case when h.schedule_type = 'weekly' then 'week' else 'day' end
  into v_habit, v_unit
  from public.habits h
  where h.id = new.habit_id;

  perform private.notify(
    m.user_id, 'friend_milestone',
    v_name || ' hit a ' || (new.data ->> 'streak') || '-' || v_unit || ' streak',
    v_habit || '. Cheer them on in ' || v_circle || '.',
    new.actor_id, new.circle_id, new.habit_id, new.id
  )
  from public.circle_members m
  where m.circle_id = new.circle_id
    and m.user_id <> new.actor_id
    -- A habit shared with two circles is one piece of news for someone in both.
    and not exists (
      select 1 from public.notifications n
      where n.user_id = m.user_id
        and n.type = 'friend_milestone'
        and n.actor_id = new.actor_id
        and n.habit_id = new.habit_id
        and n.created_at > now() - interval '1 hour'
    );
  return null;
end;
$$;

create trigger feed_events_notify
after insert on public.feed_events
for each row execute function private.feed_events_notify();

revoke execute on all functions in schema private from public, anon;

-- ---------------------------------------------------------------------------
-- The job
-- ---------------------------------------------------------------------------

insert into private.job_state (job, ran_until) values ('due-alerts', now());

select cron.schedule('send-due-alerts', '* * * * *', $$select private.run_due_alerts()$$);
