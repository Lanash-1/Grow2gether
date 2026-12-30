-- Goals: long-term targets, each owned by one person and shared with any of
-- their circles. A goal is either a number moving from a start to a target,
-- or a checklist of milestones. Progress is recorded as updates, which the
-- circles it is shared with see in their feed.
-- Clients read these tables directly; every change goes through the functions
-- at the end of this file.

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  emoji text not null default '🎯' check (char_length(emoji) between 1 and 8),
  color text not null default 'sun'
    check (color in ('leaf', 'sun', 'coral', 'sky', 'grape', 'pink')),
  -- numeric: a number moving from start_value to target_value, up or down.
  -- milestones: an ordered checklist.
  kind text not null check (kind in ('numeric', 'milestones')),
  start_value numeric(12, 2) check (abs(start_value) <= 999999999),
  target_value numeric(12, 2) check (abs(target_value) <= 999999999),
  -- Where the number stands: the latest update, or the start if there is none.
  current_value numeric(12, 2),
  unit text check (char_length(unit) between 1 and 16),
  deadline date,
  -- achieved is set and cleared by the database as progress comes and goes.
  status text not null default 'active' check (status in ('active', 'achieved', 'abandoned')),
  achieved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint goals_numeric_fields check (
    case kind
      when 'numeric' then
        start_value is not null and target_value is not null and current_value is not null
        and start_value <> target_value
      else
        start_value is null and target_value is null and current_value is null and unit is null
    end
  ),
  constraint goals_achieved_at check ((status = 'achieved') = (achieved_at is not null))
);

comment on table public.goals is 'Long-term targets, each owned by one person.';

create index goals_owner_id_idx on public.goals (owner_id);

create table public.goal_milestones (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  -- Order within the goal, from 1.
  position smallint not null,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

comment on table public.goal_milestones is 'The steps of a milestone goal, in order.';

create index goal_milestones_goal_idx on public.goal_milestones (goal_id, position);

create table public.goal_updates (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals (id) on delete cascade,
  -- The goal's owner, repeated here as on check-ins.
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- Numeric goals: where the number stood after this update.
  value numeric(12, 2) check (abs(value) <= 999999999),
  -- Milestone goals: the milestone this update ticked off.
  milestone_id uuid unique references public.goal_milestones (id) on delete cascade,
  note text check (char_length(note) between 1 and 280),
  -- Path of the photo in the checkin-photos bucket.
  photo_path text,
  -- Wall-clock time, so the latest update is the last one written.
  created_at timestamptz not null default clock_timestamp(),

  constraint goal_updates_one_kind check ((value is null) <> (milestone_id is null))
);

comment on table public.goal_updates is 'Progress on a goal: a new value, or a milestone ticked off.';

create index goal_updates_goal_created_idx on public.goal_updates (goal_id, created_at desc);
create index goal_updates_user_id_idx on public.goal_updates (user_id);

create table public.goal_shares (
  goal_id uuid not null references public.goals (id) on delete cascade,
  circle_id uuid not null references public.circles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (goal_id, circle_id)
);

comment on table public.goal_shares is 'Which circles can see a goal.';

create index goal_shares_circle_id_idx on public.goal_shares (circle_id);

alter table public.goals enable row level security;
alter table public.goal_milestones enable row level security;
alter table public.goal_updates enable row level security;
alter table public.goal_shares enable row level security;

create trigger goals_set_updated_at
before update on public.goals
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create function private.my_goal_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.goals where owner_id = (select auth.uid());
$$;

-- A person's own goals, plus those shared with a circle they are in.
create function private.visible_goal_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.goals where owner_id = (select auth.uid())
  union
  select s.goal_id
  from public.goal_shares s
  where s.circle_id in (
    select circle_id from public.circle_members where user_id = (select auth.uid())
  );
$$;

-- Photo paths are <owner id>/<habit or goal id>/<file>. A photo is visible to
-- whoever can see the habit or goal it belongs to.
create or replace function private.can_see_checkin_photo(p_path text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id text := split_part(p_path, '/', 2);
begin
  if v_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return v_id::uuid in (select private.visible_habit_ids())
    or v_id::uuid in (select private.visible_goal_ids());
end;
$$;

-- Replaces the list of circles a goal is shared with. Circles the owner is
-- not in are rejected.
create function private.set_goal_shares(p_goal_id uuid, p_owner uuid, p_circle_ids uuid[])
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

  delete from public.goal_shares
  where goal_id = p_goal_id and circle_id <> all (v_ids);

  insert into public.goal_shares (goal_id, circle_id)
  select p_goal_id, circle_id from unnest(v_ids) as wanted (circle_id)
  on conflict do nothing;
end;
$$;

-- Someone who leaves a circle takes their shared habits and goals out of it.
create or replace function private.circle_members_unshare()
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
  delete from public.goal_shares s
  using public.goals g
  where s.goal_id = g.id
    and s.circle_id = old.circle_id
    and g.owner_id = old.user_id;
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Read access
-- ---------------------------------------------------------------------------

create policy "People read their own goals and those shared with their circles"
on public.goals for select to authenticated
using (id in (select private.visible_goal_ids()));

create policy "People read milestones of goals they can see"
on public.goal_milestones for select to authenticated
using (goal_id in (select private.visible_goal_ids()));

create policy "People read updates of goals they can see"
on public.goal_updates for select to authenticated
using (goal_id in (select private.visible_goal_ids()));

-- A circle mate sees that a goal is shared with their circle, not which
-- other circles it is shared with.
create policy "People read shares of their goals and shares with their circles"
on public.goal_shares for select to authenticated
using (
  goal_id in (select private.my_goal_ids())
  or circle_id in (select private.my_circle_ids())
);

grant select on public.goals to authenticated;
grant select on public.goal_milestones to authenticated;
grant select on public.goal_updates to authenticated;
grant select on public.goal_shares to authenticated;

-- ---------------------------------------------------------------------------
-- Goals in the feed and the inbox
-- ---------------------------------------------------------------------------

alter table public.feed_events
  add column goal_id uuid references public.goals (id) on delete cascade,
  -- The update behind the event. Removing it takes the event away.
  add column goal_update_id uuid references public.goal_updates (id) on delete cascade,
  drop constraint feed_events_kind_check,
  drop constraint feed_events_habit_fields,
  -- goal_progress: an update on a shared goal. goal_achieved: it reached its target.
  add constraint feed_events_kind_check check (
    kind in (
      'checkin', 'streak_milestone', 'streak_ended', 'member_joined',
      'goal_progress', 'goal_achieved'
    )
  ),
  add constraint feed_events_subject check (
    case
      when kind in ('checkin', 'streak_milestone', 'streak_ended') then
        habit_id is not null and goal_id is null
      when kind in ('goal_progress', 'goal_achieved') then
        goal_id is not null and habit_id is null
      else habit_id is null and goal_id is null
    end
  );

create index feed_events_goal_id_idx on public.feed_events (goal_id);
create index feed_events_goal_update_id_idx on public.feed_events (goal_update_id);

-- As with habits: an event about a goal is shown only while the goal is
-- shared with the circle.
drop policy "Members read their circles' events" on public.feed_events;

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
  and (
    goal_id is null
    or exists (
      select 1 from public.goal_shares s
      where s.goal_id = feed_events.goal_id and s.circle_id = feed_events.circle_id
    )
  )
);

alter table public.notifications
  add column goal_id uuid references public.goals (id) on delete cascade;

create index notifications_goal_id_idx on public.notifications (goal_id);

-- `private.notify` gains the goal a notification is about.
drop function private.notify(uuid, text, text, text, uuid, uuid, uuid, uuid, uuid);

create function private.notify(
  p_user_id uuid,
  p_type text,
  p_title text,
  p_body text,
  p_actor_id uuid default null,
  p_circle_id uuid default null,
  p_habit_id uuid default null,
  p_event_id uuid default null,
  p_nudge_id uuid default null,
  p_goal_id uuid default null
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
    user_id, type, actor_id, circle_id, habit_id, event_id, nudge_id, goal_id,
    title, body, push_state, push_note
  )
  values (
    p_user_id, p_type, p_actor_id, p_circle_id, p_habit_id, p_event_id, p_nudge_id, p_goal_id,
    p_title, p_body,
    case when v_note is null then 'pending' else 'skipped' end, v_note
  )
  returning id into v_id;
  return v_id;
end;
$$;

-- The habit or goal a post is about, as "emoji title"; null for other posts.
create function private.event_subject(p_event public.feed_events)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select h.emoji || ' ' || h.title from public.habits h where h.id = p_event.habit_id),
    (select g.emoji || ' ' || g.title from public.goals g where g.id = p_event.goal_id)
  );
$$;

create or replace function private.event_label(p_event public.feed_events)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case p_event.kind
    when 'member_joined' then
      'You joined ' || (select c.name from public.circles c where c.id = p_event.circle_id)
    when 'streak_milestone' then
      private.event_subject(p_event) || ': ' || (p_event.data ->> 'streak') || (
        select case when h.schedule_type = 'weekly' then '-week streak' else '-day streak' end
        from public.habits h
        where h.id = p_event.habit_id
      )
    when 'streak_ended' then private.event_subject(p_event) || ': streak ended'
    when 'goal_achieved' then private.event_subject(p_event) || ': achieved'
    else private.event_subject(p_event)
  end;
$$;

create or replace function private.comments_notify()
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
    coalesce(private.event_subject(v_event) || ': ', '') || case
      when char_length(new.body) > 140 then left(new.body, 139) || '…'
      else new.body
    end,
    new.user_id, v_event.circle_id, v_event.habit_id, v_event.id,
    p_goal_id => v_event.goal_id
  );
  return null;
end;
$$;

create or replace function private.reactions_notify()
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
    new.user_id, v_event.circle_id, v_event.habit_id, v_event.id,
    p_goal_id => v_event.goal_id
  );
  return null;
end;
$$;

-- Someone joining, reaching a streak milestone or achieving a goal tells the
-- rest of the circle.
create or replace function private.feed_events_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_circle text;
  v_title text;
begin
  if new.kind not in ('member_joined', 'streak_milestone', 'goal_achieved') then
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

  if new.kind = 'goal_achieved' then
    v_title := v_name || ' achieved a goal';
  else
    select v_name || ' hit a ' || (new.data ->> 'streak')
      || case when h.schedule_type = 'weekly' then '-week streak' else '-day streak' end
    into v_title
    from public.habits h
    where h.id = new.habit_id;
  end if;

  perform private.notify(
    m.user_id, 'friend_milestone',
    v_title,
    private.event_subject(new) || '. Cheer them on in ' || v_circle || '.',
    new.actor_id, new.circle_id, new.habit_id, new.id,
    p_goal_id => new.goal_id
  )
  from public.circle_members m
  where m.circle_id = new.circle_id
    and m.user_id <> new.actor_id
    -- Something shared with two circles is one piece of news for someone in both.
    and not exists (
      select 1 from public.notifications n
      where n.user_id = m.user_id
        and n.type = 'friend_milestone'
        and n.actor_id = new.actor_id
        and n.habit_id is not distinct from new.habit_id
        and n.goal_id is not distinct from new.goal_id
        and n.created_at > now() - interval '1 hour'
    );
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Keeping a goal's standing current
-- ---------------------------------------------------------------------------

-- Brings a goal's current value and status in line with its updates and
-- milestones, and posts about it in the circles it is shared with.
--
-- Reaching the target makes the goal achieved; falling back makes it active
-- again and withdraws the news. `p_update_id` is the update that caused the
-- refresh, if one did: it is posted as progress, or as the achievement if it
-- is the one that got there.
create function private.refresh_goal(p_goal_id uuid, p_update_id uuid default null)
returns public.goals
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_goal public.goals;
  v_current numeric;
  v_reached boolean;
  v_kind text := 'goal_progress';
  v_data jsonb := '{}';
begin
  select * into v_goal from public.goals where id = p_goal_id for update;

  if v_goal.kind = 'numeric' then
    v_current := coalesce(
      (
        select u.value from public.goal_updates u
        where u.goal_id = p_goal_id
        order by u.created_at desc
        limit 1
      ),
      v_goal.start_value
    );
    v_reached := case
      when v_goal.target_value > v_goal.start_value then v_current >= v_goal.target_value
      else v_current <= v_goal.target_value
    end;
  else
    v_reached := exists (select 1 from public.goal_milestones m where m.goal_id = p_goal_id)
      and not exists (
        select 1 from public.goal_milestones m
        where m.goal_id = p_goal_id and m.completed_at is null
      );
    select jsonb_build_object('done', count(m.completed_at), 'total', count(*))
    into v_data
    from public.goal_milestones m
    where m.goal_id = p_goal_id;
  end if;

  if v_goal.status = 'active' and v_reached then
    update public.goals
    set status = 'achieved', achieved_at = now(), current_value = v_current
    where id = p_goal_id
    returning * into v_goal;
    v_kind := 'goal_achieved';
  elsif v_goal.status = 'achieved' and not v_reached then
    update public.goals
    set status = 'active', achieved_at = null, current_value = v_current
    where id = p_goal_id
    returning * into v_goal;
    delete from public.feed_events where goal_id = p_goal_id and kind = 'goal_achieved';
  elsif v_goal.current_value is distinct from v_current then
    update public.goals set current_value = v_current where id = p_goal_id
    returning * into v_goal;
  end if;

  if p_update_id is not null or v_kind = 'goal_achieved' then
    insert into public.feed_events (circle_id, actor_id, kind, goal_id, goal_update_id, data)
    select s.circle_id, v_goal.owner_id, v_kind, p_goal_id, p_update_id, v_data
    from public.goal_shares s
    where s.goal_id = p_goal_id;
  end if;
  return v_goal;
end;
$$;

-- ---------------------------------------------------------------------------
-- Live updates
-- ---------------------------------------------------------------------------

-- Keeps a person's other devices in step with their own goals. Circle mates
-- hear about progress through the feed.
create function private.goals_announce()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_goal uuid;
begin
  if tg_table_name = 'goals' then
    if tg_op = 'DELETE' then
      v_owner := old.owner_id;
    else
      v_owner := new.owner_id;
    end if;
  else
    if tg_op = 'DELETE' then
      v_goal := old.goal_id;
    else
      v_goal := new.goal_id;
    end if;
    -- Gone already when the goal itself was deleted; that is announced once.
    select g.owner_id into v_owner from public.goals g where g.id = v_goal;
  end if;
  if v_owner is not null then
    perform private.announce('user:' || v_owner, 'goals');
  end if;
  return null;
end;
$$;

create trigger goals_announce
after insert or update or delete on public.goals
for each row execute function private.goals_announce();

create trigger goal_milestones_announce
after insert or update or delete on public.goal_milestones
for each row execute function private.goals_announce();

create trigger goal_updates_announce
after insert or delete on public.goal_updates
for each row execute function private.goals_announce();

create trigger goal_shares_announce
after insert or delete on public.goal_shares
for each row execute function private.goals_announce();

-- ---------------------------------------------------------------------------
-- Changes, as functions the app calls
-- ---------------------------------------------------------------------------

-- The signed-in person's goal, locked for a change.
create function private.my_goal(p_goal_id uuid)
returns public.goals
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_goal public.goals;
begin
  select * into v_goal
  from public.goals
  where id = p_goal_id and owner_id = (select auth.uid())
  for update;
  if not found then
    raise exception 'That goal is not yours to change.';
  end if;
  return v_goal;
end;
$$;

-- Replaces a goal's milestones with `p_milestones`, a list of
-- {"id": ..., "title": ...} in order. An id names a milestone to keep, with
-- whether it is done; entries without one are new. Milestones left out go,
-- along with the updates that ticked them off.
create function private.set_goal_milestones(p_goal_id uuid, p_milestones jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := coalesce(jsonb_array_length(p_milestones), 0);
begin
  if v_count < 1 then
    raise exception 'Add at least one milestone.';
  end if;
  if v_count > 20 then
    raise exception 'A goal can have at most 20 milestones.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_milestones) as item
    where char_length(btrim(coalesce(item.value ->> 'title', ''))) not between 1 and 80
  ) then
    raise exception 'Give every milestone a name of up to 80 characters.';
  end if;

  delete from public.goal_milestones m
  where m.goal_id = p_goal_id
    and not exists (
      select 1 from jsonb_array_elements(p_milestones) as item
      where item.value ->> 'id' = m.id::text
    );

  update public.goal_milestones m
  set title = btrim(item.value ->> 'title'), position = item.ordinality
  from jsonb_array_elements(p_milestones) with ordinality as item
  where m.goal_id = p_goal_id and item.value ->> 'id' = m.id::text;

  insert into public.goal_milestones (goal_id, title, position)
  select p_goal_id, btrim(item.value ->> 'title'), item.ordinality
  from jsonb_array_elements(p_milestones) with ordinality as item
  where not exists (
    select 1 from public.goal_milestones m
    where m.goal_id = p_goal_id and m.id::text = item.value ->> 'id'
  );
end;
$$;

create function public.create_goal(
  p_title text,
  p_emoji text,
  p_color text,
  p_kind text,
  p_start_value numeric,
  p_target_value numeric,
  p_unit text,
  p_milestones jsonb,
  p_deadline date,
  p_circle_ids uuid[]
)
returns public.goals
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_goal public.goals;
begin
  perform private.assert_onboarded();
  if (select count(*) from public.goals where owner_id = v_user and status = 'active') >= 50 then
    raise exception 'You can have at most 50 active goals. Finish or drop one first.';
  end if;
  if p_kind = 'numeric' and (p_start_value is null or p_target_value is null) then
    raise exception 'Say where the number starts and where it should end.';
  end if;
  if p_kind = 'numeric' and p_start_value = p_target_value then
    raise exception 'The target has to differ from the start.';
  end if;

  insert into public.goals (
    owner_id, title, emoji, color, kind,
    start_value, target_value, current_value, unit, deadline
  )
  values (
    v_user, btrim(p_title), p_emoji, p_color, p_kind,
    case when p_kind = 'numeric' then p_start_value end,
    case when p_kind = 'numeric' then p_target_value end,
    case when p_kind = 'numeric' then p_start_value end,
    case when p_kind = 'numeric' then nullif(btrim(p_unit), '') end,
    p_deadline
  )
  returning * into v_goal;

  if p_kind = 'milestones' then
    perform private.set_goal_milestones(v_goal.id, p_milestones);
  end if;
  perform private.set_goal_shares(v_goal.id, v_user, p_circle_ids);
  return v_goal;
end;
$$;

-- Changes a goal. Its kind stays; everything else may change, and its
-- standing is worked out again from the new definition.
create function public.update_goal(
  p_goal_id uuid,
  p_title text,
  p_emoji text,
  p_color text,
  p_start_value numeric,
  p_target_value numeric,
  p_unit text,
  p_milestones jsonb,
  p_deadline date,
  p_circle_ids uuid[]
)
returns public.goals
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_goal public.goals := private.my_goal(p_goal_id);
begin
  if v_goal.kind = 'numeric' and (p_start_value is null or p_target_value is null) then
    raise exception 'Say where the number starts and where it should end.';
  end if;
  if v_goal.kind = 'numeric' and p_start_value = p_target_value then
    raise exception 'The target has to differ from the start.';
  end if;

  update public.goals
  set
    title = btrim(p_title),
    emoji = p_emoji,
    color = p_color,
    start_value = case when kind = 'numeric' then p_start_value end,
    target_value = case when kind = 'numeric' then p_target_value end,
    unit = case when kind = 'numeric' then nullif(btrim(p_unit), '') end,
    deadline = p_deadline
  where id = p_goal_id;

  if v_goal.kind = 'milestones' then
    perform private.set_goal_milestones(p_goal_id, p_milestones);
  end if;
  perform private.set_goal_shares(p_goal_id, v_goal.owner_id, p_circle_ids);
  return private.refresh_goal(p_goal_id);
end;
$$;

-- Records where a numeric goal stands now, with an optional note and photo.
create function public.log_goal_progress(
  p_goal_id uuid,
  p_value numeric,
  p_note text default null,
  p_photo_path text default null
)
returns public.goals
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_goal public.goals := private.my_goal(p_goal_id);
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_update uuid;
begin
  if v_goal.kind <> 'numeric' then
    raise exception 'This goal is a list of milestones. Tick one off instead.';
  end if;
  if v_goal.status = 'abandoned' then
    raise exception 'Pick this goal up again before updating it.';
  end if;
  if p_value is null or abs(p_value) > 999999999 then
    raise exception 'Enter where you are now.';
  end if;
  if char_length(v_note) > 280 then
    raise exception 'Notes can be up to 280 characters.';
  end if;
  if p_value = v_goal.current_value and v_note is null and p_photo_path is null then
    raise exception 'That is where you already are. Change the number or add a note.';
  end if;
  if p_photo_path is not null
    and p_photo_path not like v_goal.owner_id::text || '/' || p_goal_id::text || '/%' then
    raise exception 'That photo does not belong to this goal.';
  end if;

  insert into public.goal_updates (goal_id, user_id, value, note, photo_path)
  values (p_goal_id, v_goal.owner_id, p_value, v_note, p_photo_path)
  returning id into v_update;
  return private.refresh_goal(p_goal_id, v_update);
end;
$$;

-- Ticks a milestone off, with an optional note and photo, or unticks it.
create function public.set_milestone_done(
  p_milestone_id uuid,
  p_done boolean,
  p_note text default null,
  p_photo_path text default null
)
returns public.goals
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_milestone public.goal_milestones;
  v_goal public.goals;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_update uuid;
begin
  select * into v_milestone from public.goal_milestones where id = p_milestone_id;
  if not found then
    raise exception 'That goal is not yours to change.';
  end if;
  v_goal := private.my_goal(v_milestone.goal_id);
  if v_goal.status = 'abandoned' then
    raise exception 'Pick this goal up again before updating it.';
  end if;

  if p_done and v_milestone.completed_at is null then
    if char_length(v_note) > 280 then
      raise exception 'Notes can be up to 280 characters.';
    end if;
    if p_photo_path is not null
      and p_photo_path not like v_goal.owner_id::text || '/' || v_goal.id::text || '/%' then
      raise exception 'That photo does not belong to this goal.';
    end if;
    update public.goal_milestones set completed_at = now() where id = p_milestone_id;
    insert into public.goal_updates (goal_id, user_id, milestone_id, note, photo_path)
    values (v_goal.id, v_goal.owner_id, p_milestone_id, v_note, p_photo_path)
    returning id into v_update;
  elsif not p_done and v_milestone.completed_at is not null then
    update public.goal_milestones set completed_at = null where id = p_milestone_id;
    delete from public.goal_updates where milestone_id = p_milestone_id;
  end if;
  return private.refresh_goal(v_goal.id, v_update);
end;
$$;

-- Takes an update back: the number returns to where it stood before, or the
-- milestone is open again.
create function public.delete_goal_update(p_update_id uuid)
returns public.goals
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_update public.goal_updates;
  v_goal public.goals;
begin
  select * into v_update from public.goal_updates where id = p_update_id;
  if not found then
    raise exception 'That update is no longer there.';
  end if;
  v_goal := private.my_goal(v_update.goal_id);

  if v_update.milestone_id is not null then
    update public.goal_milestones set completed_at = null where id = v_update.milestone_id;
  end if;
  delete from public.goal_updates where id = p_update_id;
  return private.refresh_goal(v_goal.id);
end;
$$;

-- Drops a goal that is no longer wanted, or picks a dropped one up again.
-- A dropped goal keeps its history but takes no updates.
create function public.set_goal_abandoned(p_goal_id uuid, p_abandoned boolean)
returns public.goals
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_goal public.goals := private.my_goal(p_goal_id);
begin
  if p_abandoned and v_goal.status = 'achieved' then
    raise exception 'This goal is already achieved.';
  end if;
  if p_abandoned and v_goal.status = 'active' then
    update public.goals set status = 'abandoned' where id = p_goal_id;
  elsif not p_abandoned and v_goal.status = 'abandoned' then
    if (
      select count(*) from public.goals where owner_id = v_goal.owner_id and status = 'active'
    ) >= 50 then
      raise exception 'You can have at most 50 active goals. Finish or drop one first.';
    end if;
    update public.goals set status = 'active' where id = p_goal_id;
  end if;
  return private.refresh_goal(p_goal_id);
end;
$$;

create function public.delete_goal(p_goal_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.my_goal(p_goal_id);
  delete from public.goals where id = p_goal_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------

revoke execute on all functions in schema private from public, anon;
grant execute on function
  private.my_goal_ids(),
  private.visible_goal_ids(),
  private.can_see_checkin_photo(text)
to authenticated;

revoke execute on function
  public.create_goal(text, text, text, text, numeric, numeric, text, jsonb, date, uuid[]),
  public.update_goal(uuid, text, text, text, numeric, numeric, text, jsonb, date, uuid[]),
  public.log_goal_progress(uuid, numeric, text, text),
  public.set_milestone_done(uuid, boolean, text, text),
  public.delete_goal_update(uuid),
  public.set_goal_abandoned(uuid, boolean),
  public.delete_goal(uuid)
from public, anon;

grant execute on function
  public.create_goal(text, text, text, text, numeric, numeric, text, jsonb, date, uuid[]),
  public.update_goal(uuid, text, text, text, numeric, numeric, text, jsonb, date, uuid[]),
  public.log_goal_progress(uuid, numeric, text, text),
  public.set_milestone_done(uuid, boolean, text, text),
  public.delete_goal_update(uuid),
  public.set_goal_abandoned(uuid, boolean),
  public.delete_goal(uuid)
to authenticated;
