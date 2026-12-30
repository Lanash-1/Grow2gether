-- Getting pushes out of the database.
--
-- The dispatcher is an Edge Function. It is asked to run the moment a push is
-- queued, and again every minute while any are waiting, in case a run failed.

create extension if not exists pg_net with schema extensions;

-- Values that differ per project and so cannot live in a migration: where the
-- dispatcher is and the publishable key to call it with. See the README.
create table private.app_config (
  key text primary key,
  value text not null
);

comment on table private.app_config is 'Per-project values the database needs, set once after the migrations.';

alter table private.app_config enable row level security;

-- Asks the dispatcher to run. Does nothing until the project is configured.
-- The request leaves after the transaction commits and is not waited for.
create function private.kick_dispatcher()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_key text;
begin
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
end;
$$;

create function private.notifications_kick()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from changed where push_state = 'pending') then
    perform private.kick_dispatcher();
  end if;
  return null;
end;
$$;

create trigger notifications_kick
after insert on public.notifications
referencing new table as changed
for each statement execute function private.notifications_kick();

-- ---------------------------------------------------------------------------
-- The push decision on its own, so it can be asked without writing anything
-- ---------------------------------------------------------------------------

-- Whether a notification of `p_type` for `p_user_id` would be pushed right
-- now: null if so, otherwise the reason it would only reach the inbox. The
-- reasons are checked in this order: the person switched the type off; they
-- muted the circle it comes from; it is their quiet hours (reminders they set
-- themselves still go out); they have already had five pushes today about
-- other people's activity; they have no device to push to.
create function private.push_decision(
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

  if p_type in ('reaction', 'comment', 'friend_milestone', 'member_joined') and (
    select count(*) from public.notifications n
    where n.user_id = p_user_id
      and n.type in ('reaction', 'comment', 'friend_milestone', 'member_joined')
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

-- Writes a notification for `p_user_id`, pushed or inbox-only as
-- `push_decision` says. Returns its id, or null when nothing was written:
-- alerts about a person's own habits are dropped when switched off, while
-- everything else still reaches the inbox.
create or replace function private.notify(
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

revoke execute on all functions in schema private from public, anon;

select cron.schedule(
  'retry-pending-pushes',
  '* * * * *',
  $$select private.kick_dispatcher()
    where exists (select 1 from public.notifications where push_state = 'pending')$$
);

-- The scheduler keeps a row per run; a few days of them is plenty.
select cron.schedule(
  'trim-job-history',
  '15 3 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '3 days'$$
);
