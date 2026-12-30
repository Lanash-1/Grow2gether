-- Circles: private groups of 2 to 12 people, joined with an invite code.
-- Clients read circles and members directly; every change goes through the
-- functions at the end of this file, so the rules live in one place.

-- Helpers that policies and functions call. This schema is not exposed by the API.
create schema private;
grant usage on schema private to authenticated;

-- Circle mates can read each other's profile rows (see the policy below), so
-- private preferences cannot live on the profile. They get their own table
-- together with the notification work.
alter table public.profiles drop column settings;

create table public.circles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  emoji text not null default '🌱' check (char_length(emoji) between 1 and 8),
  color text not null default 'leaf'
    check (color in ('leaf', 'sun', 'coral', 'sky', 'grape', 'pink')),
  -- Decides when the circle's week ends and its recap is posted. Taken from the creator.
  timezone text not null default 'UTC',
  -- Eight characters from an alphabet without I, O, 0 and 1, which are easy to misread.
  invite_code text not null unique check (invite_code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  owner_id uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.circles is 'Private groups. The owner is always also a member.';

create index circles_owner_id_idx on public.circles (owner_id);

create table public.circle_members (
  circle_id uuid not null references public.circles (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- Silences this circle's social notifications for this person.
  muted boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (circle_id, user_id)
);

comment on table public.circle_members is 'Who is in which circle.';

create index circle_members_user_id_idx on public.circle_members (user_id);

alter table public.circles enable row level security;
alter table public.circle_members enable row level security;

create trigger circles_set_updated_at
before update on public.circles
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- These run with the definer's rights so that a policy on circle_members can
-- ask about circle_members without recursing into itself.

create function private.my_circle_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select circle_id from public.circle_members where user_id = (select auth.uid());
$$;

create function private.my_circle_mate_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select distinct theirs.user_id
  from public.circle_members mine
  join public.circle_members theirs using (circle_id)
  where mine.user_id = (select auth.uid());
$$;

create function private.is_circle_member(p_circle_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.circle_members
    where circle_id = p_circle_id and user_id = (select auth.uid())
  );
$$;

create function private.assert_onboarded()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles where id = (select auth.uid())) then
    raise exception 'Finish setting up your profile first.';
  end if;
end;
$$;

create function private.assert_circle_owner(p_circle_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.circles
    where id = p_circle_id and owner_id = (select auth.uid())
  ) then
    raise exception 'Only the circle owner can do that.';
  end if;
end;
$$;

-- Random bytes come from gen_random_uuid(), skipping the bytes that hold the
-- fixed version and variant bits. 256 is a multiple of 32, so each character
-- is equally likely.
create function private.new_invite_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  positions constant int[] := array[0, 1, 2, 3, 4, 5, 10, 11];
  bytes bytea;
  code text;
  i int;
begin
  loop
    bytes := uuid_send(gen_random_uuid());
    code := '';
    foreach i in array positions loop
      code := code || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.circles where invite_code = code);
  end loop;
  return code;
end;
$$;

-- Accepts codes typed in lower case or with spaces and dashes.
create function private.normalize_invite_code(p_code text)
returns text
language sql
immutable
set search_path = ''
as $$
  select upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

create function private.circles_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'Unknown timezone: %', new.timezone using errcode = '22023';
  end if;
  new.name = btrim(new.name);
  return new;
end;
$$;

create trigger circles_validate
before insert or update on public.circles
for each row execute function private.circles_validate();

-- A person who deletes their account hands each circle they own to its
-- longest-standing other member. A circle with nobody else is deleted.
create function private.profiles_release_circles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_circle_id uuid;
  v_heir uuid;
begin
  for v_circle_id in select id from public.circles where owner_id = old.id loop
    -- The join skips members whose own profile is being deleted in the same
    -- statement: their membership rows are only removed once it ends.
    select m.user_id into v_heir
    from public.circle_members m
    join public.profiles p on p.id = m.user_id
    where m.circle_id = v_circle_id and m.user_id <> old.id
    order by m.joined_at, m.user_id
    limit 1;

    if v_heir is null then
      delete from public.circles where id = v_circle_id;
    else
      update public.circles set owner_id = v_heir where id = v_circle_id;
    end if;
  end loop;
  return old;
end;
$$;

create trigger profiles_release_circles
before delete on public.profiles
for each row execute function private.profiles_release_circles();

-- ---------------------------------------------------------------------------
-- Read access
-- ---------------------------------------------------------------------------

create policy "Members read their circles"
on public.circles for select to authenticated
using (id in (select private.my_circle_ids()));

create policy "Members read who is in their circles"
on public.circle_members for select to authenticated
using (circle_id in (select private.my_circle_ids()));

create policy "People read the profiles of their circle mates"
on public.profiles for select to authenticated
using (id in (select private.my_circle_mate_ids()));

grant select on public.circles to authenticated;
grant select on public.circle_members to authenticated;

-- ---------------------------------------------------------------------------
-- Live updates
-- ---------------------------------------------------------------------------

-- Changes are announced on private broadcast topics. Clients refetch what the
-- event names; the payload never carries the data itself.
--   circle:<circle id>   to that circle's members
--   user:<user id>       to that person only

create function private.can_read_topic(p_topic text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id text := split_part(p_topic, ':', 2);
begin
  if v_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  if p_topic like 'circle:%' then
    return private.is_circle_member(v_id::uuid);
  end if;
  if p_topic like 'user:%' then
    return v_id::uuid = (select auth.uid());
  end if;
  return false;
end;
$$;

create policy "People receive broadcasts for their circles and themselves"
on realtime.messages for select to authenticated
using (private.can_read_topic((select realtime.topic())));

create function private.announce(p_topic text, p_kind text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send(jsonb_build_object('kind', p_kind), 'changed', p_topic, true);
end;
$$;

create function private.circle_members_announce()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.circle_members;
begin
  if tg_op = 'DELETE' then
    v_row := old;
  else
    v_row := new;
  end if;
  perform private.announce('circle:' || v_row.circle_id, 'members');
  -- So the person's other devices pick up circles they joined, left or were removed from.
  perform private.announce('user:' || v_row.user_id, 'circles');
  return null;
end;
$$;

create trigger circle_members_announce
after insert or delete on public.circle_members
for each row execute function private.circle_members_announce();

create function private.circles_announce()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.announce('circle:' || new.id, 'circle');
  return null;
end;
$$;

create trigger circles_announce
after update on public.circles
for each row execute function private.circles_announce();

-- ---------------------------------------------------------------------------
-- Changes, as functions the app calls
-- ---------------------------------------------------------------------------

create function public.create_circle(
  p_name text,
  p_emoji text default '🌱',
  p_color text default 'leaf'
)
returns public.circles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_circle public.circles;
begin
  perform private.assert_onboarded();
  if (select count(*) from public.circle_members where user_id = v_user) >= 20 then
    raise exception 'You can be in at most 20 circles.';
  end if;

  insert into public.circles (name, emoji, color, timezone, invite_code, owner_id)
  select p_name, p_emoji, p_color, p.timezone, private.new_invite_code(), v_user
  from public.profiles p
  where p.id = v_user
  returning * into v_circle;

  insert into public.circle_members (circle_id, user_id) values (v_circle.id, v_user);
  return v_circle;
end;
$$;

-- What someone holding an invite code may see before joining.
create function public.preview_circle(p_code text)
returns table (
  id uuid,
  name text,
  emoji text,
  color text,
  member_count integer,
  is_member boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id,
    c.name,
    c.emoji,
    c.color,
    (select count(*)::integer from public.circle_members m where m.circle_id = c.id),
    exists (
      select 1 from public.circle_members m
      where m.circle_id = c.id and m.user_id = (select auth.uid())
    )
  from public.circles c
  where c.invite_code = private.normalize_invite_code(p_code);
$$;

create function public.join_circle(p_code text)
returns public.circles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_circle public.circles;
begin
  perform private.assert_onboarded();

  -- Locking the circle row makes concurrent joins take turns, so the cap holds.
  select * into v_circle
  from public.circles
  where invite_code = private.normalize_invite_code(p_code)
  for update;

  if not found then
    raise exception 'That invite code does not match any circle.';
  end if;
  if exists (
    select 1 from public.circle_members where circle_id = v_circle.id and user_id = v_user
  ) then
    return v_circle;
  end if;
  if (select count(*) from public.circle_members where circle_id = v_circle.id) >= 12 then
    raise exception 'This circle is full. A circle holds up to 12 people.';
  end if;
  if (select count(*) from public.circle_members where user_id = v_user) >= 20 then
    raise exception 'You can be in at most 20 circles.';
  end if;

  insert into public.circle_members (circle_id, user_id) values (v_circle.id, v_user);
  return v_circle;
end;
$$;

create function public.update_circle(
  p_circle_id uuid,
  p_name text,
  p_emoji text,
  p_color text
)
returns public.circles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_circle public.circles;
begin
  perform private.assert_circle_owner(p_circle_id);
  update public.circles
  set name = p_name, emoji = p_emoji, color = p_color
  where id = p_circle_id
  returning * into v_circle;
  return v_circle;
end;
$$;

-- The old code stops working at once.
create function public.reset_invite_code(p_circle_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  perform private.assert_circle_owner(p_circle_id);
  update public.circles
  set invite_code = private.new_invite_code()
  where id = p_circle_id
  returning invite_code into v_code;
  return v_code;
end;
$$;

create function public.transfer_circle_ownership(p_circle_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.assert_circle_owner(p_circle_id);
  if not exists (
    select 1 from public.circle_members where circle_id = p_circle_id and user_id = p_user_id
  ) then
    raise exception 'That person is not in this circle.';
  end if;
  update public.circles set owner_id = p_user_id where id = p_circle_id;
end;
$$;

create function public.remove_circle_member(p_circle_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.assert_circle_owner(p_circle_id);
  if p_user_id = (select auth.uid()) then
    raise exception 'To go yourself, leave the circle instead.';
  end if;
  delete from public.circle_members where circle_id = p_circle_id and user_id = p_user_id;
end;
$$;

-- The owner can leave only once someone else owns the circle, unless they are
-- the last person in it, in which case the circle goes with them.
create function public.leave_circle(p_circle_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_owner uuid;
begin
  select owner_id into v_owner from public.circles where id = p_circle_id for update;
  if not found then
    return;
  end if;

  if v_owner = v_user then
    if exists (
      select 1 from public.circle_members where circle_id = p_circle_id and user_id <> v_user
    ) then
      raise exception 'Hand the circle to another member before you leave.';
    end if;
    delete from public.circles where id = p_circle_id;
  else
    delete from public.circle_members where circle_id = p_circle_id and user_id = v_user;
  end if;
end;
$$;

create function public.delete_circle(p_circle_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.assert_circle_owner(p_circle_id);
  delete from public.circles where id = p_circle_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------

revoke execute on all functions in schema private from public, anon;
grant execute on function
  private.my_circle_ids(),
  private.my_circle_mate_ids(),
  private.is_circle_member(uuid),
  private.can_read_topic(text)
to authenticated;

revoke execute on function
  public.create_circle(text, text, text),
  public.preview_circle(text),
  public.join_circle(text),
  public.update_circle(uuid, text, text, text),
  public.reset_invite_code(uuid),
  public.transfer_circle_ownership(uuid, uuid),
  public.remove_circle_member(uuid, uuid),
  public.leave_circle(uuid),
  public.delete_circle(uuid)
from public, anon;

grant execute on function
  public.create_circle(text, text, text),
  public.preview_circle(text),
  public.join_circle(text),
  public.update_circle(uuid, text, text, text),
  public.reset_invite_code(uuid),
  public.transfer_circle_ownership(uuid, uuid),
  public.remove_circle_member(uuid, uuid),
  public.leave_circle(uuid),
  public.delete_circle(uuid)
to authenticated;
