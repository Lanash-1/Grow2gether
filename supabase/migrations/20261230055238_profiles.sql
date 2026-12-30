-- Profiles: one row per person, created when they finish onboarding.
-- A signed-in user without a profile row has not been onboarded yet.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null
    check (char_length(btrim(display_name)) between 1 and 40),
  character_kind text not null default 'sprout'
    check (character_kind in ('sprout', 'pebble', 'ember', 'drop', 'puff', 'spike', 'cap', 'nova')),
  character_name text not null
    check (char_length(btrim(character_name)) between 1 and 24),
  character_color text not null default 'leaf'
    check (character_color in ('leaf', 'sun', 'coral', 'sky', 'grape', 'pink')),
  -- IANA name such as 'Asia/Kolkata'; decides where this person's day begins and ends.
  timezone text not null default 'UTC',
  -- Lifetime XP. Written only by the server; see the grants below.
  xp integer not null default 0 check (xp >= 0),
  -- Notification toggles, quiet hours and similar preferences.
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'One row per onboarded person.';

alter table public.profiles enable row level security;

-- Shared by every table that tracks updated_at.
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create function public.profiles_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'Unknown timezone: %', new.timezone using errcode = '22023';
  end if;
  new.display_name = btrim(new.display_name);
  new.character_name = btrim(new.character_name);
  return new;
end;
$$;

create trigger profiles_validate
before insert or update on public.profiles
for each row execute function public.profiles_validate();

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create policy "People read their own profile"
on public.profiles for select to authenticated
using (id = (select auth.uid()));

create policy "People create their own profile"
on public.profiles for insert to authenticated
with check (id = (select auth.uid()));

create policy "People update their own profile"
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

-- Column-level grants keep xp out of reach of clients.
grant select on public.profiles to authenticated;
grant insert (id, display_name, character_kind, character_name, character_color, timezone, settings)
  on public.profiles to authenticated;
grant update (display_name, character_kind, character_name, character_color, timezone, settings)
  on public.profiles to authenticated;
