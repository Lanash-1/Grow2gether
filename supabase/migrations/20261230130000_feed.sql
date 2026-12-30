-- The circle feed: what members did, with reactions and comments.
-- Events are written by triggers, never by clients. Reactions and comments
-- go through the functions at the end of this file.

create table public.feed_events (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles (id) on delete cascade,
  -- Whose event it is.
  actor_id uuid not null references public.profiles (id) on delete cascade,
  -- checkin: completed a shared habit. streak_milestone: reached 7, 30, 100
  -- or 365. streak_ended: a streak of note broke. member_joined: joined the circle.
  kind text not null
    check (kind in ('checkin', 'streak_milestone', 'streak_ended', 'member_joined')),
  habit_id uuid references public.habits (id) on delete cascade,
  -- The check-in behind the event. Undoing it takes the event away.
  checkin_id uuid references public.checkins (id) on delete cascade,
  -- Details that belong to the kind, such as {"streak": 7}.
  data jsonb not null default '{}',
  -- Wall-clock time, so events written in one transaction keep their order.
  created_at timestamptz not null default clock_timestamp(),

  constraint feed_events_habit_fields check (
    (kind = 'member_joined') = (habit_id is null)
  )
);

comment on table public.feed_events is 'Per-circle timeline of what members did.';

create index feed_events_circle_created_idx on public.feed_events (circle_id, created_at desc);
create index feed_events_checkin_id_idx on public.feed_events (checkin_id);
create index feed_events_habit_id_idx on public.feed_events (habit_id);
create index feed_events_actor_id_idx on public.feed_events (actor_id);

create table public.reactions (
  event_id uuid not null references public.feed_events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  emoji text not null check (emoji in ('👏', '🔥', '💪', '❤️', '😂', '🎉')),
  created_at timestamptz not null default now(),
  primary key (event_id, user_id, emoji)
);

comment on table public.reactions is 'Emoji responses to feed events.';

create index reactions_user_id_idx on public.reactions (user_id);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.feed_events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);

comment on table public.comments is 'Text responses to feed events.';

create index comments_event_created_idx on public.comments (event_id, created_at);
create index comments_user_id_idx on public.comments (user_id);

alter table public.feed_events enable row level security;
alter table public.reactions enable row level security;
alter table public.comments enable row level security;

-- ---------------------------------------------------------------------------
-- Read access
-- ---------------------------------------------------------------------------

-- An event about a habit is shown only while the habit is shared with the
-- circle, so unsharing a habit hides its past events there.
create policy "Members read their circles' events"
on public.feed_events for select to authenticated
using (
  circle_id in (select private.my_circle_ids())
  and (
    habit_id is null
    or exists (
      select 1 from public.habit_shares s
      where s.habit_id = feed_events.habit_id and s.circle_id = feed_events.circle_id
    )
  )
);

create policy "People read reactions to events they can see"
on public.reactions for select to authenticated
using (event_id in (select id from public.feed_events));

create policy "People read comments on events they can see"
on public.comments for select to authenticated
using (event_id in (select id from public.feed_events));

grant select on public.feed_events to authenticated;
grant select on public.reactions to authenticated;
grant select on public.comments to authenticated;

-- ---------------------------------------------------------------------------
-- Writing events
-- ---------------------------------------------------------------------------

-- Completing a shared habit tells each circle it is shared with. An amount
-- short of the target tells no one, and falling back below it withdraws the news.
create function private.checkins_feed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.completed and not new.completed then
    delete from public.feed_events where checkin_id = new.id;
  elsif new.completed and (tg_op = 'INSERT' or not old.completed) then
    insert into public.feed_events (circle_id, actor_id, kind, habit_id, checkin_id)
    select s.circle_id, new.user_id, 'checkin', new.habit_id, new.id
    from public.habit_shares s
    where s.habit_id = new.habit_id;
  end if;
  return null;
end;
$$;

-- Named to run before checkins_refresh_stats, so a milestone follows the
-- check-in that earned it.
create trigger checkins_feed
after insert or update of completed on public.checkins
for each row execute function private.checkins_feed();

-- Refreshing the stats now also announces a streak milestone, when the
-- check-in carried the streak up to or past one.
create or replace function private.checkins_refresh_stats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before integer;
  v_after integer;
  v_milestone integer;
begin
  if tg_op = 'DELETE' then
    perform private.recompute_habit_stats(old.habit_id);
    return null;
  end if;

  select current_streak into v_before from public.habit_stats where habit_id = new.habit_id;
  perform private.recompute_habit_stats(new.habit_id);

  if new.completed and (tg_op = 'INSERT' or not old.completed) then
    select current_streak into v_after from public.habit_stats where habit_id = new.habit_id;
    select max(m) into v_milestone
    from unnest(array[7, 30, 100, 365]) as m
    where m > coalesce(v_before, 0) and m <= v_after;

    if v_milestone is not null then
      insert into public.feed_events (circle_id, actor_id, kind, habit_id, checkin_id, data)
      select
        s.circle_id, new.user_id, 'streak_milestone', new.habit_id, new.id,
        jsonb_build_object('streak', v_milestone)
      from public.habit_shares s
      where s.habit_id = new.habit_id;
    end if;
  end if;
  return null;
end;
$$;

-- Joining is news for the circle. Leaving takes a person's events, reactions
-- and comments out of it.
create function private.circle_members_feed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    -- The person who creates a circle is its first member; that is not news.
    if exists (
      select 1 from public.circle_members m
      where m.circle_id = new.circle_id and m.user_id <> new.user_id
    ) then
      insert into public.feed_events (circle_id, actor_id, kind)
      values (new.circle_id, new.user_id, 'member_joined');
    end if;
    return null;
  end if;

  delete from public.feed_events
  where circle_id = old.circle_id and actor_id = old.user_id;
  delete from public.reactions r
  using public.feed_events e
  where r.event_id = e.id and e.circle_id = old.circle_id and r.user_id = old.user_id;
  delete from public.comments c
  using public.feed_events e
  where c.event_id = e.id and e.circle_id = old.circle_id and c.user_id = old.user_id;
  return null;
end;
$$;

create trigger circle_members_feed
after insert or delete on public.circle_members
for each row execute function private.circle_members_feed();

-- ---------------------------------------------------------------------------
-- Live updates
-- ---------------------------------------------------------------------------

create function private.feed_events_announce()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.announce('circle:' || old.circle_id, 'feed');
  else
    perform private.announce('circle:' || new.circle_id, 'feed');
  end if;
  return null;
end;
$$;

create trigger feed_events_announce
after insert or delete on public.feed_events
for each row execute function private.feed_events_announce();

-- Reactions and comments. When they go because their event was deleted, the
-- event is no longer found and its own announcement covers it.
create function private.feed_responses_announce()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_id uuid;
begin
  if tg_op = 'DELETE' then
    v_event_id := old.event_id;
  else
    v_event_id := new.event_id;
  end if;
  perform private.announce('circle:' || e.circle_id, 'feed')
  from public.feed_events e
  where e.id = v_event_id;
  return null;
end;
$$;

create trigger reactions_announce
after insert or delete on public.reactions
for each row execute function private.feed_responses_announce();

create trigger comments_announce
after insert or delete on public.comments
for each row execute function private.feed_responses_announce();

-- ---------------------------------------------------------------------------
-- Changes, as functions the app calls
-- ---------------------------------------------------------------------------

-- Raises unless the signed-in person can see the event.
create function private.assert_can_see_event(p_event_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.assert_onboarded();
  if not exists (
    select 1 from public.feed_events e
    where e.id = p_event_id
      and private.is_circle_member(e.circle_id)
      and (
        e.habit_id is null
        or exists (
          select 1 from public.habit_shares s
          where s.habit_id = e.habit_id and s.circle_id = e.circle_id
        )
      )
  ) then
    raise exception 'That post is no longer available.';
  end if;
end;
$$;

-- Adds the person's reaction, or takes it back if it is already there.
-- Returns whether the reaction is now on.
create function public.toggle_reaction(p_event_id uuid, p_emoji text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  perform private.assert_can_see_event(p_event_id);
  if p_emoji is null or p_emoji not in ('👏', '🔥', '💪', '❤️', '😂', '🎉') then
    raise exception 'That reaction is not available.';
  end if;

  delete from public.reactions
  where event_id = p_event_id and user_id = v_user and emoji = p_emoji;
  if found then
    return false;
  end if;

  insert into public.reactions (event_id, user_id, emoji)
  values (p_event_id, v_user, p_emoji)
  on conflict do nothing;
  return true;
end;
$$;

create function public.add_comment(p_event_id uuid, p_body text)
returns public.comments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_body text := btrim(coalesce(p_body, ''));
  v_comment public.comments;
begin
  perform private.assert_can_see_event(p_event_id);
  if v_body = '' then
    raise exception 'Write something first.';
  end if;
  if char_length(v_body) > 500 then
    raise exception 'Comments can be up to 500 characters.';
  end if;

  insert into public.comments (event_id, user_id, body)
  values (p_event_id, (select auth.uid()), v_body)
  returning * into v_comment;
  return v_comment;
end;
$$;

-- A comment can be removed by its author, or by the owner of the circle it is in.
create function public.delete_comment(p_comment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  delete from public.comments c
  using public.feed_events e, public.circles k
  where c.id = p_comment_id
    and e.id = c.event_id
    and k.id = e.circle_id
    and (c.user_id = v_user or k.owner_id = v_user);
  if not found then
    raise exception 'That comment is not yours to remove.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------

revoke execute on all functions in schema private from public, anon;

revoke execute on function
  public.toggle_reaction(uuid, text),
  public.add_comment(uuid, text),
  public.delete_comment(uuid)
from public, anon;

grant execute on function
  public.toggle_reaction(uuid, text),
  public.add_comment(uuid, text),
  public.delete_comment(uuid)
to authenticated;
