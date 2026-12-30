-- Habits and check-ins.
-- A habit belongs to one person and may be shared with any of their circles.
-- A check-in records one habit on one of the person's local dates.
-- Clients read these tables directly; every change goes through the functions
-- at the end of this file.

create table public.habits (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 60),
  emoji text not null default '✅' check (char_length(emoji) between 1 and 8),
  color text not null default 'leaf'
    check (color in ('leaf', 'sun', 'coral', 'sky', 'grape', 'pink')),
  -- check: done or not. count: an amount against a daily target.
  kind text not null default 'check' check (kind in ('check', 'count')),
  -- Count habits only: the amount that completes a day, and what is counted.
  target numeric(10, 2) check (target > 0 and target <= 100000),
  unit text check (char_length(unit) between 1 and 16),
  -- daily: every day. weekdays: the listed days. weekly: any N days of the week.
  schedule_type text not null default 'daily'
    check (schedule_type in ('daily', 'weekdays', 'weekly')),
  -- ISO weekdays, 1 (Monday) to 7 (Sunday).
  weekdays smallint[],
  times_per_week smallint check (times_per_week between 1 and 7),
  -- Local times of day at which to remind the owner.
  reminder_times time[] not null default '{}' check (cardinality(reminder_times) <= 5),
  -- The owner's local date when the habit was created. Nothing is expected before it.
  start_date date not null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint habits_count_fields check ((kind = 'count') = (target is not null)),
  constraint habits_unit_needs_count check (unit is null or kind = 'count'),
  constraint habits_schedule_fields check (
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

comment on table public.habits is 'Recurring routines, each owned by one person.';

create index habits_owner_id_idx on public.habits (owner_id);

create table public.habit_shares (
  habit_id uuid not null references public.habits (id) on delete cascade,
  circle_id uuid not null references public.circles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (habit_id, circle_id)
);

comment on table public.habit_shares is 'Which circles can see a habit.';

create index habit_shares_circle_id_idx on public.habit_shares (circle_id);

create table public.checkins (
  id uuid primary key default gen_random_uuid(),
  habit_id uuid not null references public.habits (id) on delete cascade,
  -- The habit's owner, repeated here so a person's day can be read in one query.
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- The person's local calendar date this check-in counts for.
  local_date date not null,
  -- Always 1 for check habits; the amount so far for count habits.
  value numeric(10, 2) not null default 1 check (value > 0 and value <= 100000),
  -- Whether the day was completed, judged against the target at the time.
  completed boolean not null default true,
  note text check (char_length(note) between 1 and 280),
  -- Path of the photo in the checkin-photos bucket.
  photo_path text,
  -- True when it was recorded the day after, for the day before.
  backfilled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (habit_id, local_date)
);

comment on table public.checkins is 'One row per habit per local date on which something was recorded.';

create index checkins_user_date_idx on public.checkins (user_id, local_date);

alter table public.habits enable row level security;
alter table public.habit_shares enable row level security;
alter table public.checkins enable row level security;

create trigger habits_set_updated_at
before update on public.habits
for each row execute function public.set_updated_at();

create trigger checkins_set_updated_at
before update on public.checkins
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Today's date where the signed-in person lives.
create function private.my_today()
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select (now() at time zone p.timezone)::date
  from public.profiles p
  where p.id = (select auth.uid());
$$;

create function private.my_habit_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.habits where owner_id = (select auth.uid());
$$;

-- A person's own habits, plus those shared with a circle they are in.
create function private.visible_habit_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.habits where owner_id = (select auth.uid())
  union
  select s.habit_id
  from public.habit_shares s
  where s.circle_id in (
    select circle_id from public.circle_members where user_id = (select auth.uid())
  );
$$;

-- Photo paths are <owner id>/<habit id>/<file>. A photo is visible to whoever
-- can see the habit it belongs to.
create function private.can_see_checkin_photo(p_path text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_habit text := split_part(p_path, '/', 2);
begin
  if v_habit !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return v_habit::uuid in (select private.visible_habit_ids());
end;
$$;

-- Replaces the list of circles a habit is shared with. Circles the owner is
-- not in are rejected.
create function private.set_habit_shares(p_habit_id uuid, p_owner uuid, p_circle_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[] := coalesce(p_circle_ids, '{}');
begin
  if exists (
    select 1 from unnest(v_ids) as wanted (circle_id)
    where not exists (
      select 1 from public.circle_members m
      where m.circle_id = wanted.circle_id and m.user_id = p_owner
    )
  ) then
    raise exception 'You can only share with circles you are in.';
  end if;

  delete from public.habit_shares
  where habit_id = p_habit_id and circle_id <> all (v_ids);

  insert into public.habit_shares (habit_id, circle_id)
  select p_habit_id, circle_id from unnest(v_ids) as wanted (circle_id)
  on conflict do nothing;
end;
$$;

-- Someone who leaves a circle takes their shared habits out of it.
create function private.circle_members_unshare()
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
  return null;
end;
$$;

create trigger circle_members_unshare
after delete on public.circle_members
for each row execute function private.circle_members_unshare();

-- ---------------------------------------------------------------------------
-- Read access
-- ---------------------------------------------------------------------------

create policy "People read their own habits and those shared with their circles"
on public.habits for select to authenticated
using (id in (select private.visible_habit_ids()));

-- A circle mate sees that a habit is shared with their circle, not which
-- other circles it is shared with.
create policy "People read shares of their habits and shares with their circles"
on public.habit_shares for select to authenticated
using (
  habit_id in (select private.my_habit_ids())
  or circle_id in (select private.my_circle_ids())
);

create policy "People read check-ins of habits they can see"
on public.checkins for select to authenticated
using (habit_id in (select private.visible_habit_ids()));

grant select on public.habits to authenticated;
grant select on public.habit_shares to authenticated;
grant select on public.checkins to authenticated;

-- ---------------------------------------------------------------------------
-- Photos
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('checkin-photos', 'checkin-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

create policy "People upload check-in photos into their own folder"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'checkin-photos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "People view check-in photos of habits they can see"
on storage.objects for select to authenticated
using (
  bucket_id = 'checkin-photos'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or private.can_see_checkin_photo(name)
  )
);

create policy "People delete their own check-in photos"
on storage.objects for delete to authenticated
using (
  bucket_id = 'checkin-photos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

-- ---------------------------------------------------------------------------
-- Live updates
-- ---------------------------------------------------------------------------

-- Keeps a person's other devices in step with their own habits and check-ins.

create function private.habits_announce()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.announce('user:' || new.owner_id, 'habits');
  return null;
end;
$$;

create trigger habits_announce
after insert or update on public.habits
for each row execute function private.habits_announce();

create function private.checkins_announce()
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
  return null;
end;
$$;

create trigger checkins_announce
after insert or update or delete on public.checkins
for each row execute function private.checkins_announce();

-- ---------------------------------------------------------------------------
-- Changes, as functions the app calls
-- ---------------------------------------------------------------------------

create function public.create_habit(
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
begin
  perform private.assert_onboarded();
  if (
    select count(*) from public.habits where owner_id = v_user and archived_at is null
  ) >= 50 then
    raise exception 'You can have at most 50 active habits. Archive one first.';
  end if;

  insert into public.habits (
    owner_id, title, emoji, color, kind, target, unit,
    schedule_type, weekdays, times_per_week, reminder_times, start_date
  )
  values (
    v_user, btrim(p_title), p_emoji, p_color, p_kind, p_target, nullif(btrim(p_unit), ''),
    p_schedule_type,
    (select array_agg(distinct d order by d) from unnest(p_weekdays) as d),
    p_times_per_week,
    coalesce((select array_agg(distinct t order by t) from unnest(p_reminder_times) as t), '{}'),
    private.my_today()
  )
  returning * into v_habit;

  perform private.set_habit_shares(v_habit.id, v_user, p_circle_ids);
  return v_habit;
end;
$$;

create function public.update_habit(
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
begin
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
    reminder_times =
      coalesce((select array_agg(distinct t order by t) from unnest(p_reminder_times) as t), '{}')
  where id = p_habit_id and owner_id = v_user
  returning * into v_habit;

  if not found then
    raise exception 'That habit is not yours to change.';
  end if;

  perform private.set_habit_shares(v_habit.id, v_user, p_circle_ids);
  return v_habit;
end;
$$;

-- An archived habit keeps its history but is no longer expected or shown as due.
create function public.set_habit_archived(p_habit_id uuid, p_archived boolean)
returns public.habits
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_habit public.habits;
begin
  update public.habits
  set archived_at = case when p_archived then coalesce(archived_at, now()) end
  where id = p_habit_id and owner_id = (select auth.uid())
  returning * into v_habit;

  if not found then
    raise exception 'That habit is not yours to change.';
  end if;
  return v_habit;
end;
$$;

-- Records a habit for today or, as a late entry, for yesterday. Calling it
-- again for the same date replaces what was recorded.
create function public.check_in(
  p_habit_id uuid,
  p_date date,
  p_value numeric default null,
  p_note text default null,
  p_photo_path text default null
)
returns public.checkins
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_today date := private.my_today();
  v_habit public.habits;
  v_value numeric;
  v_note text := nullif(btrim(p_note), '');
  v_checkin public.checkins;
begin
  select * into v_habit from public.habits where id = p_habit_id and owner_id = v_user;
  if not found then
    raise exception 'That habit is not yours to check in.';
  end if;
  if v_habit.archived_at is not null then
    raise exception 'This habit is archived.';
  end if;

  if p_date is null or p_date > v_today or p_date < v_today - 1 then
    raise exception 'You can check in for today or yesterday only.';
  end if;
  if p_date < v_habit.start_date then
    raise exception 'This habit did not exist yet on that day.';
  end if;
  if v_habit.schedule_type = 'weekdays'
    and not (extract(isodow from p_date)::smallint = any (v_habit.weekdays)) then
    raise exception 'This habit is not scheduled for that day.';
  end if;

  if v_habit.kind = 'check' then
    v_value := 1;
  else
    if p_value is null or p_value <= 0 then
      raise exception 'Enter an amount above zero.';
    end if;
    v_value := p_value;
  end if;

  if p_photo_path is not null
    and p_photo_path not like v_user::text || '/' || p_habit_id::text || '/%' then
    raise exception 'That photo does not belong to this habit.';
  end if;

  insert into public.checkins (
    habit_id, user_id, local_date, value, completed, note, photo_path, backfilled
  )
  values (
    p_habit_id, v_user, p_date, v_value,
    v_habit.kind = 'check' or v_value >= v_habit.target,
    v_note, p_photo_path, p_date < v_today
  )
  on conflict (habit_id, local_date) do update
  set
    value = excluded.value,
    completed = excluded.completed,
    note = excluded.note,
    photo_path = excluded.photo_path
  returning * into v_checkin;

  return v_checkin;
end;
$$;

-- A check-in can be taken back on the day it was made.
create function public.undo_check_in(p_habit_id uuid, p_date date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_made_on date;
begin
  select (c.created_at at time zone p.timezone)::date into v_made_on
  from public.checkins c
  join public.profiles p on p.id = c.user_id
  where c.habit_id = p_habit_id and c.local_date = p_date and c.user_id = v_user;

  if not found then
    return;
  end if;
  if v_made_on <> private.my_today() then
    raise exception 'A check-in can only be undone on the day it was made.';
  end if;

  delete from public.checkins
  where habit_id = p_habit_id and local_date = p_date and user_id = v_user;
end;
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------

revoke execute on all functions in schema private from public, anon;
grant execute on function
  private.my_habit_ids(),
  private.visible_habit_ids(),
  private.can_see_checkin_photo(text)
to authenticated;

revoke execute on function
  public.create_habit(text, text, text, text, numeric, text, text, smallint[], smallint, time[], uuid[]),
  public.update_habit(uuid, text, text, text, text, numeric, text, text, smallint[], smallint, time[], uuid[]),
  public.set_habit_archived(uuid, boolean),
  public.check_in(uuid, date, numeric, text, text),
  public.undo_check_in(uuid, date)
from public, anon;

grant execute on function
  public.create_habit(text, text, text, text, numeric, text, text, smallint[], smallint, time[], uuid[]),
  public.update_habit(uuid, text, text, text, text, numeric, text, text, smallint[], smallint, time[], uuid[]),
  public.set_habit_archived(uuid, boolean),
  public.check_in(uuid, date, numeric, text, text),
  public.undo_check_in(uuid, date)
to authenticated;
