-- Tells other screens when a person changes how they look.
--
-- A name, a buddy or its color shows wherever the person does: member lists,
-- boards, the feed, chat and notices. Such a change is rare, so one
-- announcement per circle that refreshes all of those is enough.

create function private.profiles_announce()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_circle_id uuid;
begin
  if new.display_name is not distinct from old.display_name
    and new.character_kind is not distinct from old.character_kind
    and new.character_name is not distinct from old.character_name
    and new.character_color is not distinct from old.character_color
  then
    return null;
  end if;

  -- The person's other devices.
  perform private.announce('user:' || new.id, 'profile');
  for v_circle_id in
    select m.circle_id from public.circle_members m where m.user_id = new.id
  loop
    perform private.announce('circle:' || v_circle_id, 'people');
  end loop;
  return null;
end;
$$;

create trigger profiles_announce
after update of display_name, character_kind, character_name, character_color
on public.profiles
for each row execute function private.profiles_announce();

revoke execute on all functions in schema private from public, anon;
