-- Notifications and nudges.
--
-- Everything a person should hear about becomes a row in `notifications`.
-- That row is their inbox entry, and it is also the outbox for pushes: the
-- rules below decide, when the row is written, whether it should be pushed to
-- their devices or only wait in the inbox.

-- ---------------------------------------------------------------------------
-- Preferences
-- ---------------------------------------------------------------------------

create function private.notification_types()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'reminder', 'end_of_day', 'streak_at_risk',
    'nudge', 'nudge_reply',
    'reaction', 'comment', 'friend_milestone', 'member_joined',
    'last_one_pending', 'chat', 'weekly_recap'
  ];
$$;

-- Preferences are private, unlike profiles, which circle mates can read.
create table public.user_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  -- Notification types the person has switched off.
  muted_types text[] not null default '{}'
    check (muted_types <@ private.notification_types()),
  -- During quiet hours nothing is pushed except reminders the person set themselves.
  quiet_hours boolean not null default true,
  quiet_start time not null default '22:30',
  quiet_end time not null default '07:00',
  -- When the end-of-day summary of unfinished habits is sent.
  end_of_day_time time not null default '20:00',
  updated_at timestamptz not null default now()
);

comment on table public.user_settings is 'Notification preferences, one row per person.';

create trigger user_settings_set_updated_at
before update on public.user_settings
for each row execute function public.set_updated_at();

alter table public.user_settings enable row level security;

create policy "People read their own settings"
on public.user_settings for select to authenticated
using (user_id = (select auth.uid()));

grant select on public.user_settings to authenticated;

create function private.profiles_create_settings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_settings (user_id) values (new.id) on conflict do nothing;
  return null;
end;
$$;

create trigger profiles_create_settings
after insert on public.profiles
for each row execute function private.profiles_create_settings();

insert into public.user_settings (user_id)
select id from public.profiles
on conflict do nothing;

-- A muted circle sends no pushes. What happens there still reaches the inbox.
create table public.circle_mutes (
  circle_id uuid not null,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (circle_id, user_id),
  -- Leaving the circle forgets the mute.
  foreign key (circle_id, user_id)
    references public.circle_members (circle_id, user_id) on delete cascade
);

comment on table public.circle_mutes is 'Circles a person has muted.';

-- Mutes were first a column on circle_members, where circle mates could read
-- it. It was never used.
alter table public.circle_members drop column muted;

create index circle_mutes_user_id_idx on public.circle_mutes (user_id);

alter table public.circle_mutes enable row level security;

create policy "People read their own mutes"
on public.circle_mutes for select to authenticated
using (user_id = (select auth.uid()));

grant select on public.circle_mutes to authenticated;

-- ---------------------------------------------------------------------------
-- Devices
-- ---------------------------------------------------------------------------

create table public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null check (platform in ('android', 'ios', 'web')),
  -- The device's messaging token; for a browser, its push endpoint.
  token text not null unique check (char_length(token) between 1 and 4096),
  -- Browsers only: the keys a message to this endpoint is encrypted with.
  web_keys jsonb,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

comment on table public.push_tokens is 'Where to push: one row per device or browser a person is signed in on.';

create index push_tokens_user_id_idx on public.push_tokens (user_id);

-- No policies: tokens are written through the functions below and read only
-- by the dispatcher.
alter table public.push_tokens enable row level security;

-- ---------------------------------------------------------------------------
-- Nudges
-- ---------------------------------------------------------------------------

create table public.nudges (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  habit_id uuid not null references public.habits (id) on delete cascade,
  -- The circle the sender saw the habit in.
  circle_id uuid not null references public.circles (id) on delete cascade,
  -- The recipient's day the nudge is about.
  local_date date not null,
  message text not null check (char_length(message) between 1 and 140),
  -- When the recipient answered "On it".
  replied_at timestamptz,
  created_at timestamptz not null default now(),

  constraint nudges_once_a_day unique (sender_id, habit_id, local_date),
  constraint nudges_not_to_self check (sender_id <> recipient_id)
);

comment on table public.nudges is 'A reminder from one circle member to another about a habit still open today.';

create index nudges_habit_date_idx on public.nudges (habit_id, local_date);
create index nudges_recipient_id_idx on public.nudges (recipient_id);
create index nudges_circle_id_idx on public.nudges (circle_id);

alter table public.nudges enable row level security;

create policy "People read nudges they sent or received"
on public.nudges for select to authenticated
using (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()));

grant select on public.nudges to authenticated;

-- ---------------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------------

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  -- Who it is for.
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type = any (private.notification_types())),
  -- Who caused it, if a person did.
  actor_id uuid references public.profiles (id) on delete cascade,
  -- What it is about; the app opens the most specific of these.
  circle_id uuid references public.circles (id) on delete cascade,
  habit_id uuid references public.habits (id) on delete cascade,
  event_id uuid references public.feed_events (id) on delete cascade,
  nudge_id uuid references public.nudges (id) on delete cascade,
  title text not null,
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  -- pending: waiting to be pushed. sending: claimed by the dispatcher.
  -- sent, failed: how the push went. skipped: inbox only; push_note says why.
  push_state text not null
    check (push_state in ('pending', 'sending', 'sent', 'failed', 'skipped')),
  push_note text,
  pushed_at timestamptz
);

comment on table public.notifications is 'Each person''s inbox, and the outbox their pushes are sent from.';

create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;
create index notifications_outbox_idx on public.notifications (created_at)
  where push_state in ('pending', 'sending');
create index notifications_actor_id_idx on public.notifications (actor_id);
create index notifications_circle_id_idx on public.notifications (circle_id);
create index notifications_habit_id_idx on public.notifications (habit_id);
create index notifications_event_id_idx on public.notifications (event_id);
create index notifications_nudge_id_idx on public.notifications (nudge_id);

alter table public.notifications enable row level security;

create policy "People read their own notifications"
on public.notifications for select to authenticated
using (user_id = (select auth.uid()));

grant select on public.notifications to authenticated;

-- The inbox refreshes when something arrives or is read. One announcement per
-- person per statement, however many rows it touched.
create function private.notifications_announce_new()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.announce('user:' || c.user_id, 'inbox')
  from (select distinct user_id from changed) as c;
  return null;
end;
$$;

create trigger notifications_announce_new
after insert on public.notifications
referencing new table as changed
for each statement execute function private.notifications_announce_new();

create function private.notifications_announce_read()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.announce('user:' || c.user_id, 'inbox')
  from (
    select distinct n.user_id
    from changed n
    join before o on o.id = n.id
    where n.read_at is distinct from o.read_at
  ) as c;
  return null;
end;
$$;

create trigger notifications_announce_read
after update on public.notifications
referencing old table as before new table as changed
for each statement execute function private.notifications_announce_read();

-- Writes a notification for `p_user_id` and decides whether to push it.
-- Returns its id, or null when nothing was written.
--
-- Pushed unless, in this order: the person switched the type off; they muted
-- the circle it comes from; it is their quiet hours (reminders they set
-- themselves still go out); they have already had five pushes today about
-- other people's activity; or they have no device to push to.
--
-- Alerts about a person's own habits are not written at all when switched
-- off. Everything else still reaches the inbox.
create function private.notify(
  p_user_id uuid,
  p_type text,
  p_title text,
  p_body text,
  p_actor_id uuid default null,
  p_circle_id uuid default null,
  p_habit_id uuid default null,
  p_event_id uuid default null,
  p_nudge_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings public.user_settings;
  v_timezone text;
  v_local timestamp;
  v_now time;
  v_quiet boolean := false;
  v_note text;
  v_id uuid;
begin
  select s.* into v_settings from public.user_settings s where s.user_id = p_user_id;
  select p.timezone into v_timezone from public.profiles p where p.id = p_user_id;
  if v_timezone is null then
    return null; -- No such person.
  end if;
  v_local := now() at time zone v_timezone;
  v_now := v_local::time;

  if p_type = any (v_settings.muted_types) then
    if p_type in ('reminder', 'end_of_day', 'streak_at_risk') then
      return null;
    end if;
    v_note := 'type_off';
  end if;

  if v_note is null and p_circle_id is not null and exists (
    select 1 from public.circle_mutes m
    where m.circle_id = p_circle_id and m.user_id = p_user_id
  ) then
    v_note := 'circle_muted';
  end if;

  if v_note is null and v_settings.quiet_hours and p_type <> 'reminder' then
    if v_settings.quiet_start < v_settings.quiet_end then
      v_quiet := v_now >= v_settings.quiet_start and v_now < v_settings.quiet_end;
    elsif v_settings.quiet_start > v_settings.quiet_end then
      -- The window runs over midnight.
      v_quiet := v_now >= v_settings.quiet_start or v_now < v_settings.quiet_end;
    end if;
    if v_quiet then
      v_note := 'quiet_hours';
    end if;
  end if;

  if v_note is null
    and p_type in ('reaction', 'comment', 'friend_milestone', 'member_joined')
    and (
      select count(*) from public.notifications n
      where n.user_id = p_user_id
        and n.type in ('reaction', 'comment', 'friend_milestone', 'member_joined')
        and n.push_state in ('pending', 'sending', 'sent')
        and (n.created_at at time zone v_timezone)::date = v_local::date
    ) >= 5
  then
    v_note := 'daily_cap';
  end if;

  if v_note is null and not exists (
    select 1 from public.push_tokens t where t.user_id = p_user_id
  ) then
    v_note := 'no_device';
  end if;

  insert into public.notifications (
    user_id, type, actor_id, circle_id, habit_id, event_id, nudge_id,
    title, body, push_state, push_note
  )
  values (
    p_user_id, p_type, p_actor_id, p_circle_id, p_habit_id, p_event_id, p_nudge_id,
    p_title, p_body,
    case when v_note is null then 'pending' else 'skipped' end, v_note
  )
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Habits still open
-- ---------------------------------------------------------------------------

-- Whether the habit still wants doing on `p_date`: it is scheduled that day
-- and not done, and for N-per-week habits the week's target is not yet met.
create function private.habit_due_on(p_habit_id uuid, p_date date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select
      h.archived_at is null
      and p_date >= h.start_date
      and not exists (
        select 1 from public.checkins c
        where c.habit_id = h.id and c.local_date = p_date and c.completed
      )
      and case h.schedule_type
        when 'weekdays' then extract(isodow from p_date)::smallint = any (h.weekdays)
        when 'weekly' then (
          select count(*) from public.checkins c
          where c.habit_id = h.id
            and c.completed
            and c.local_date between private.week_start(p_date) and private.week_start(p_date) + 6
        ) < h.times_per_week
        else true
      end
    from public.habits h
    where h.id = p_habit_id
  ), false);
$$;

-- ---------------------------------------------------------------------------
-- Changes, as functions the app calls
-- ---------------------------------------------------------------------------

-- Changes the signed-in person's preferences. Anything left out stays as it is.
create function public.update_settings(
  p_muted_types text[] default null,
  p_quiet_hours boolean default null,
  p_quiet_start time default null,
  p_quiet_end time default null,
  p_end_of_day_time time default null
)
returns public.user_settings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings public.user_settings;
begin
  perform private.assert_onboarded();
  if p_muted_types is not null and not (p_muted_types <@ private.notification_types()) then
    raise exception 'That is not a kind of notification.';
  end if;

  update public.user_settings s
  set
    muted_types = coalesce(
      (select array_agg(distinct t order by t) from unnest(p_muted_types) as t),
      case when p_muted_types is null then s.muted_types else '{}' end
    ),
    quiet_hours = coalesce(p_quiet_hours, s.quiet_hours),
    quiet_start = coalesce(p_quiet_start, s.quiet_start),
    quiet_end = coalesce(p_quiet_end, s.quiet_end),
    end_of_day_time = coalesce(p_end_of_day_time, s.end_of_day_time)
  where s.user_id = (select auth.uid())
  returning * into v_settings;
  return v_settings;
end;
$$;

create function public.set_circle_muted(p_circle_id uuid, p_muted boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if not private.is_circle_member(p_circle_id) then
    raise exception 'You are not in that circle.';
  end if;
  if p_muted then
    insert into public.circle_mutes (circle_id, user_id)
    values (p_circle_id, v_user)
    on conflict do nothing;
  else
    delete from public.circle_mutes where circle_id = p_circle_id and user_id = v_user;
  end if;
end;
$$;

-- Remembers where to push for the signed-in person. A device that changes
-- hands moves to whoever is signed in on it now.
create function public.register_push_token(
  p_platform text,
  p_token text,
  p_web_keys jsonb default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.assert_onboarded();
  if p_platform is null or p_platform not in ('android', 'ios', 'web') then
    raise exception 'Unknown kind of device.';
  end if;
  if coalesce(p_token, '') = '' or char_length(p_token) > 4096 then
    raise exception 'That device cannot receive notifications.';
  end if;

  insert into public.push_tokens (user_id, platform, token, web_keys)
  values ((select auth.uid()), p_platform, p_token, p_web_keys)
  on conflict (token) do update
  set
    user_id = excluded.user_id,
    platform = excluded.platform,
    web_keys = excluded.web_keys,
    last_seen_at = now();
end;
$$;

-- Called when signing out, so the device stops getting this person's pushes.
create function public.unregister_push_token(p_token text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_tokens
  where token = p_token and user_id = (select auth.uid());
$$;

-- Nudges the owner of a habit that is still open today, from a circle the
-- habit is shared with. One nudge per sender per habit per day, and a habit
-- takes at most three a day.
create function public.send_nudge(
  p_habit_id uuid,
  p_circle_id uuid,
  p_message text default null
)
returns public.nudges
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_habit public.habits;
  v_owner public.profiles;
  v_sender text;
  v_date date;
  v_message text := btrim(coalesce(p_message, ''));
  v_nudge public.nudges;
begin
  perform private.assert_onboarded();

  select h.* into v_habit
  from public.habits h
  join public.habit_shares s on s.habit_id = h.id
  where h.id = p_habit_id
    and h.archived_at is null
    and s.circle_id = p_circle_id
    and private.is_circle_member(p_circle_id);
  if not found then
    raise exception 'That habit is not shared with you.';
  end if;
  if v_habit.owner_id = v_user then
    raise exception 'You cannot nudge yourself.';
  end if;

  select p.* into v_owner from public.profiles p where p.id = v_habit.owner_id;
  v_date := (now() at time zone v_owner.timezone)::date;
  if not private.habit_due_on(p_habit_id, v_date) then
    raise exception '% does not need a nudge for this today.', v_owner.display_name;
  end if;

  if v_message = '' then
    v_message := 'You can do it!';
  elsif char_length(v_message) > 140 then
    raise exception 'Nudges can be up to 140 characters.';
  end if;

  -- One at a time per habit, so the daily limit cannot be overshot.
  perform pg_advisory_xact_lock(hashtextextended(p_habit_id::text, 0));
  if exists (
    select 1 from public.nudges n
    where n.sender_id = v_user and n.habit_id = p_habit_id and n.local_date = v_date
  ) then
    raise exception 'You already nudged % about this today.', v_owner.display_name;
  end if;
  if (
    select count(*) from public.nudges n
    where n.habit_id = p_habit_id and n.local_date = v_date
  ) >= 3 then
    raise exception '% has had enough nudges about this today.', v_owner.display_name;
  end if;

  insert into public.nudges (sender_id, recipient_id, habit_id, circle_id, local_date, message)
  values (v_user, v_owner.id, p_habit_id, p_circle_id, v_date, v_message)
  returning * into v_nudge;

  select p.display_name into v_sender from public.profiles p where p.id = v_user;
  perform private.notify(
    v_owner.id, 'nudge',
    v_sender || ' nudged you',
    v_habit.emoji || ' ' || v_habit.title || ': ' || v_message,
    p_actor_id => v_user,
    p_circle_id => p_circle_id,
    p_habit_id => p_habit_id,
    p_nudge_id => v_nudge.id
  );
  return v_nudge;
end;
$$;

-- The recipient's quick answer to a nudge: "On it". Tells the sender, once.
create function public.reply_to_nudge(p_nudge_id uuid)
returns public.nudges
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_nudge public.nudges;
  v_habit public.habits;
  v_name text;
begin
  update public.nudges n
  set replied_at = now()
  where n.id = p_nudge_id and n.recipient_id = v_user and n.replied_at is null
  returning * into v_nudge;

  if not found then
    select n.* into v_nudge
    from public.nudges n
    where n.id = p_nudge_id and n.recipient_id = v_user;
    if not found then
      raise exception 'That nudge is not yours to answer.';
    end if;
    return v_nudge; -- Already answered.
  end if;

  select h.* into v_habit from public.habits h where h.id = v_nudge.habit_id;
  select p.display_name into v_name from public.profiles p where p.id = v_user;
  perform private.notify(
    v_nudge.sender_id, 'nudge_reply',
    v_name || ' is on it',
    v_habit.emoji || ' ' || v_habit.title,
    p_actor_id => v_user,
    p_circle_id => v_nudge.circle_id,
    p_habit_id => v_nudge.habit_id,
    p_nudge_id => v_nudge.id
  );
  return v_nudge;
end;
$$;

-- Marks the given notifications as read, or all of them when none are given.
create function public.mark_notifications_read(p_ids uuid[] default null)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.notifications
  set read_at = now()
  where user_id = (select auth.uid())
    and read_at is null
    and (p_ids is null or id = any (p_ids));
$$;

-- ---------------------------------------------------------------------------
-- The dispatcher's side
-- ---------------------------------------------------------------------------

-- Hands the dispatcher the pushes that are waiting, with the devices to send
-- each one to, and marks them as being sent. A push that waited more than ten
-- minutes is no longer worth sending; one that was claimed and never reported
-- on is given up.
create function public.claim_pushes(p_limit integer default 50)
returns table (
  notification_id uuid,
  type text,
  title text,
  body text,
  circle_id uuid,
  habit_id uuid,
  event_id uuid,
  nudge_id uuid,
  tokens jsonb
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.notifications n
  set push_state = 'skipped', push_note = 'expired'
  where n.push_state = 'pending' and n.created_at < now() - interval '10 minutes';

  update public.notifications n
  set push_state = 'failed', push_note = 'dispatcher_timeout'
  where n.push_state = 'sending' and n.pushed_at < now() - interval '5 minutes';

  return query
  with picked as (
    select n.id
    from public.notifications n
    where n.push_state = 'pending'
    order by n.created_at
    limit greatest(1, least(coalesce(p_limit, 50), 200))
    for update skip locked
  ),
  claimed as (
    update public.notifications n
    set push_state = 'sending', pushed_at = now()
    from picked
    where n.id = picked.id
    returning n.*
  )
  select
    c.id, c.type, c.title, c.body, c.circle_id, c.habit_id, c.event_id, c.nudge_id,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'platform', t.platform, 'token', t.token, 'web_keys', t.web_keys
      ))
      from public.push_tokens t
      where t.user_id = c.user_id
    ), '[]'::jsonb)
  from claimed c
  order by c.created_at;
end;
$$;

-- Records how the dispatcher's pushes went. `p_results` is a list of
-- {"notification_id", "state": "sent" | "failed" | "skipped", "note"}.
-- `p_dead_token_ids` are devices the push service says are gone.
create function public.finish_pushes(p_results jsonb, p_dead_token_ids uuid[] default '{}')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.notifications n
  set
    push_state = r.state,
    push_note = r.note,
    pushed_at = now()
  from jsonb_to_recordset(coalesce(p_results, '[]'::jsonb))
    as r (notification_id uuid, state text, note text)
  where n.id = r.notification_id
    and n.push_state = 'sending'
    and r.state in ('sent', 'failed', 'skipped');

  delete from public.push_tokens where id = any (coalesce(p_dead_token_ids, '{}'));
end;
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------

revoke execute on all functions in schema private from public, anon;

revoke execute on function
  public.update_settings(text[], boolean, time, time, time),
  public.set_circle_muted(uuid, boolean),
  public.register_push_token(text, text, jsonb),
  public.unregister_push_token(text),
  public.send_nudge(uuid, uuid, text),
  public.reply_to_nudge(uuid),
  public.mark_notifications_read(uuid[]),
  public.claim_pushes(integer),
  public.finish_pushes(jsonb, uuid[])
from public, anon, authenticated;

grant execute on function
  public.update_settings(text[], boolean, time, time, time),
  public.set_circle_muted(uuid, boolean),
  public.register_push_token(text, text, jsonb),
  public.unregister_push_token(text),
  public.send_nudge(uuid, uuid, text),
  public.reply_to_nudge(uuid),
  public.mark_notifications_read(uuid[])
to authenticated;

-- Only the dispatcher, which runs with the service role.
grant execute on function
  public.claim_pushes(integer),
  public.finish_pushes(jsonb, uuid[])
to service_role;
