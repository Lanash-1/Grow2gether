-- Circle chat: one text thread per circle.
--
-- Messages are written through `send_message` and read by the circle's
-- members. Each person has a mark per circle saying how far they have read;
-- what came after it is unread. Chat notifications are batched: while a
-- person has an unread one for a circle, later messages update it rather
-- than adding (and pushing) another.

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);

comment on table public.messages is 'Circle chat. Text only.';

create index messages_circle_created_idx on public.messages (circle_id, created_at desc);
create index messages_sender_id_idx on public.messages (sender_id);

create table public.chat_reads (
  circle_id uuid not null references public.circles (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (circle_id, user_id)
);

comment on table public.chat_reads is
  'How far each person has read each circle''s chat. Also tells whether they have it open.';

create index chat_reads_user_id_idx on public.chat_reads (user_id);

alter table public.messages enable row level security;
alter table public.chat_reads enable row level security;

-- Messages stay when their sender leaves the circle; the sender no longer
-- sees them.
create policy "Members read their circles' messages"
on public.messages for select to authenticated
using (circle_id in (select private.my_circle_ids()));

create policy "People read their own chat marks"
on public.chat_reads for select to authenticated
using (user_id = (select auth.uid()));

grant select on public.messages, public.chat_reads to authenticated;

-- The message a chat notification quotes. Deleting the message takes the
-- notification with it, so removed words do not linger in an inbox.
alter table public.notifications
  add column message_id uuid references public.messages (id) on delete cascade;

create index notifications_message_id_idx on public.notifications (message_id);

-- ---------------------------------------------------------------------------
-- Reading
-- ---------------------------------------------------------------------------

-- Marks a circle's chat as read by `p_user_id` up to now, and with it their
-- chat notifications from that circle.
create function private.mark_chat_read(p_circle_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before timestamptz;
  v_news boolean;
begin
  select r.read_at into v_before
  from public.chat_reads r
  where r.circle_id = p_circle_id and r.user_id = p_user_id;

  v_news := exists (
    select 1 from public.messages m
    where m.circle_id = p_circle_id
      and m.sender_id <> p_user_id
      and (v_before is null or m.created_at > v_before)
  );

  insert into public.chat_reads (circle_id, user_id, read_at)
  values (p_circle_id, p_user_id, now())
  on conflict (circle_id, user_id) do update set read_at = excluded.read_at;

  update public.notifications n
  set read_at = now()
  where n.user_id = p_user_id
    and n.type = 'chat'
    and n.circle_id = p_circle_id
    and n.read_at is null;

  -- The person's other devices drop their unread count. A chat left open
  -- marks itself read every minute; that is not news.
  if v_news then
    perform private.announce('user:' || p_user_id, 'chat');
  end if;
end;
$$;

-- Called when the chat is opened, when a message arrives while it is open,
-- and once a minute for as long as it stays open.
create function public.mark_chat_read(p_circle_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_circle_member(p_circle_id) then
    perform private.mark_chat_read(p_circle_id, (select auth.uid()));
  end if;
end;
$$;

-- How many messages from others the signed-in person has not read, for each
-- of their circles. Someone who has never opened a chat counts from the day
-- they joined.
create function public.chat_unread()
returns table (circle_id uuid, unread integer)
language sql
stable
security definer
set search_path = ''
as $$
  select m.circle_id, count(g.id)::integer
  from public.circle_members m
  left join public.chat_reads r on r.circle_id = m.circle_id and r.user_id = m.user_id
  left join public.messages g
    on g.circle_id = m.circle_id
    and g.sender_id <> m.user_id
    and g.created_at > coalesce(r.read_at, m.joined_at)
  where m.user_id = (select auth.uid())
  group by m.circle_id;
$$;

-- ---------------------------------------------------------------------------
-- Writing
-- ---------------------------------------------------------------------------

create function public.send_message(p_circle_id uuid, p_body text)
returns public.messages
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_body text := btrim(coalesce(p_body, ''));
  v_message public.messages;
begin
  if not private.is_circle_member(p_circle_id) then
    raise exception 'You are not in that circle.';
  end if;
  if v_body = '' then
    raise exception 'Write something first.';
  end if;
  if char_length(v_body) > 1000 then
    raise exception 'Messages can be up to 1000 characters.';
  end if;
  if (
    select count(*) from public.messages m
    where m.sender_id = v_user and m.created_at > now() - interval '1 minute'
  ) >= 30 then
    raise exception 'That is a lot of messages. Give it a minute.';
  end if;

  -- Whoever answers has seen what came before.
  perform private.mark_chat_read(p_circle_id, v_user);

  insert into public.messages (circle_id, sender_id, body)
  values (p_circle_id, v_user, v_body)
  returning * into v_message;
  return v_message;
end;
$$;

-- A message can be removed by its sender, or by the owner of the circle.
create function public.delete_message(p_message_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  delete from public.messages g
  using public.circles c
  where g.id = p_message_id
    and c.id = g.circle_id
    and (
      (g.sender_id = v_user and private.is_circle_member(g.circle_id))
      or c.owner_id = v_user
    );
  if not found then
    raise exception 'That message is not yours to remove.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------------

-- Tells the other members about a new message. Someone who has read the chat
-- in the last two minutes has it open and is not told. Someone who already
-- has an unread chat notification from this circle gets that one updated
-- with the count and the latest message, without another push.
create function private.messages_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_circle text;
  v_sender text;
  v_text text := case
    when char_length(new.body) > 140 then left(new.body, 139) || '…'
    else new.body
  end;
  v_member record;
  v_open uuid;
  v_count integer;
  v_id uuid;
begin
  select c.name into v_circle from public.circles c where c.id = new.circle_id;
  select p.display_name into v_sender from public.profiles p where p.id = new.sender_id;

  for v_member in
    select m.user_id, m.joined_at, r.read_at
    from public.circle_members m
    left join public.chat_reads r on r.circle_id = m.circle_id and r.user_id = m.user_id
    where m.circle_id = new.circle_id and m.user_id <> new.sender_id
  loop
    continue when v_member.read_at > now() - interval '2 minutes';

    select n.id into v_open
    from public.notifications n
    where n.user_id = v_member.user_id
      and n.type = 'chat'
      and n.circle_id = new.circle_id
      and n.read_at is null
      and n.created_at > now() - interval '12 hours'
    order by n.created_at desc
    limit 1;

    if v_open is null then
      v_id := private.notify(
        v_member.user_id, 'chat', v_sender || ' in ' || v_circle, v_text,
        new.sender_id, new.circle_id
      );
      update public.notifications n set message_id = new.id where n.id = v_id;
    else
      select count(*) into v_count
      from public.messages g
      where g.circle_id = new.circle_id
        and g.sender_id <> v_member.user_id
        and g.created_at > coalesce(v_member.read_at, v_member.joined_at);

      update public.notifications n
      set
        title = case
          when v_count > 1 then v_count || ' new messages in ' || v_circle
          else v_sender || ' in ' || v_circle
        end,
        body = case when v_count > 1 then v_sender || ': ' || v_text else v_text end,
        actor_id = new.sender_id,
        message_id = new.id
      where n.id = v_open;
      perform private.announce('user:' || v_member.user_id, 'inbox');
    end if;
  end loop;
  return null;
end;
$$;

create trigger messages_notify
after insert on public.messages
for each row execute function private.messages_notify();

-- An inbox also changes when entries go: a removed message takes its
-- notification along.
create function private.notifications_announce_gone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.announce('user:' || c.user_id, 'inbox')
  from (select distinct user_id from gone) as c;
  return null;
end;
$$;

create trigger notifications_announce_gone
after delete on public.notifications
referencing old table as gone
for each statement execute function private.notifications_announce_gone();

-- ---------------------------------------------------------------------------
-- Live updates and housekeeping
-- ---------------------------------------------------------------------------

create function private.messages_announce()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.announce('circle:' || old.circle_id, 'chat');
  else
    perform private.announce('circle:' || new.circle_id, 'chat');
  end if;
  return null;
end;
$$;

create trigger messages_announce
after insert or delete on public.messages
for each row execute function private.messages_announce();

-- Someone who leaves a circle and comes back starts from the day they return.
create function private.circle_members_forget_chat()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.chat_reads r
  where r.circle_id = old.circle_id and r.user_id = old.user_id;
  return null;
end;
$$;

create trigger circle_members_forget_chat
after delete on public.circle_members
for each row execute function private.circle_members_forget_chat();

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------

revoke execute on all functions in schema private from public, anon;

revoke execute on function
  public.send_message(uuid, text),
  public.delete_message(uuid),
  public.mark_chat_read(uuid),
  public.chat_unread()
from public, anon;

grant execute on function
  public.send_message(uuid, text),
  public.delete_message(uuid),
  public.mark_chat_read(uuid),
  public.chat_unread()
to authenticated;
