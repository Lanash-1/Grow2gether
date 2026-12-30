import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { cleanUp, failure, makeUser, ok } from './helpers.mjs';

const numeric = {
  p_title: 'Run 100 km',
  p_emoji: '🏃',
  p_color: 'coral',
  p_kind: 'numeric',
  p_start_value: 0,
  p_target_value: 100,
  p_unit: 'km',
  p_milestones: null,
  p_deadline: null,
  p_circle_ids: [],
};

const checklist = {
  p_title: 'Launch the site',
  p_emoji: '🚀',
  p_color: 'sky',
  p_kind: 'milestones',
  p_start_value: null,
  p_target_value: null,
  p_unit: null,
  p_milestones: [{ title: 'Design' }, { title: 'Build' }, { title: 'Ship' }],
  p_deadline: null,
  p_circle_ids: [],
};

let ana, ben, cy, circle, other;

before(async () => {
  [ana, ben, cy] = await Promise.all(['Ana', 'Ben', 'Cy'].map((name) => makeUser(name)));
  circle = await ok(ana.client.rpc('create_circle', { p_name: 'Goal getters' }));
  other = await ok(ana.client.rpc('create_circle', { p_name: 'Second circle' }));
  await ok(ben.client.rpc('join_circle', { p_code: circle.invite_code }));
  await ok(ben.client.rpc('join_circle', { p_code: other.invite_code }));
});

after(cleanUp);

const create = (user, changes = {}) =>
  ok(user.client.rpc('create_goal', { ...numeric, ...changes }));
const log = (user, goal, value, extra = {}) =>
  user.client.rpc('log_goal_progress', { p_goal_id: goal.id, p_value: value, ...extra });
const goalOf = async (user, goal) =>
  (await ok(user.client.from('goals').select('*').eq('id', goal.id)))[0];
const milestonesOf = (user, goal) =>
  ok(
    user.client
      .from('goal_milestones')
      .select('id, title, position, completed_at')
      .eq('goal_id', goal.id)
      .order('position'),
  );
const updatesOf = (user, goal) =>
  ok(
    user.client
      .from('goal_updates')
      .select('id, value, milestone_id, note')
      .eq('goal_id', goal.id)
      .order('created_at'),
  );
/** The posts about a goal in one circle, oldest first, as `user` sees them. */
const posts = (user, goal, circleId = circle.id) =>
  ok(
    user.client
      .from('feed_events')
      .select('id, kind, goal_update_id, data')
      .eq('goal_id', goal.id)
      .eq('circle_id', circleId)
      .order('created_at'),
  );
const tick = (user, milestone, done = true, extra = {}) =>
  user.client.rpc('set_milestone_done', { p_milestone_id: milestone.id, p_done: done, ...extra });

test('a numeric goal starts where it starts', async () => {
  const goal = await create(ana, { p_deadline: '2027-06-30' });
  assert.equal(goal.status, 'active');
  assert.equal(Number(goal.start_value), 0);
  assert.equal(Number(goal.target_value), 100);
  assert.equal(Number(goal.current_value), 0);
  assert.equal(goal.unit, 'km');
  assert.equal(goal.deadline, '2027-06-30');
  assert.equal(goal.achieved_at, null);
});

test('a goal needs a sensible definition', async () => {
  assert.match(
    await failure(ana.client.rpc('create_goal', { ...numeric, p_target_value: 0 })),
    /differ from the start/,
  );
  assert.match(
    await failure(ana.client.rpc('create_goal', { ...numeric, p_target_value: null })),
    /where the number starts/,
  );
  await failure(ana.client.rpc('create_goal', { ...numeric, p_title: '   ' }));
  await failure(ana.client.rpc('create_goal', { ...numeric, p_kind: 'wish' }));
  assert.match(
    await failure(ana.client.rpc('create_goal', { ...checklist, p_milestones: [] })),
    /at least one milestone/,
  );
  assert.match(
    await failure(ana.client.rpc('create_goal', { ...checklist, p_milestones: [{ title: ' ' }] })),
    /every milestone a name/,
  );
  assert.match(
    await failure(
      ana.client.rpc('create_goal', {
        ...checklist,
        p_milestones: Array.from({ length: 21 }, (_, i) => ({ title: `Step ${i + 1}` })),
      }),
    ),
    /at most 20/,
  );
  assert.match(
    await failure(ana.client.rpc('create_goal', { ...numeric, p_circle_ids: [crypto.randomUUID()] })),
    /circles you are in/,
  );
});

test('progress moves the number, and reaching the target achieves the goal', async () => {
  const goal = await create(ana, { p_circle_ids: [circle.id] });

  let now = await ok(log(ana, goal, 42.5, { p_note: '  Long run today  ' }));
  assert.equal(Number(now.current_value), 42.5);
  assert.equal(now.status, 'active');

  assert.match(await failure(log(ana, goal, 42.5)), /already are/);
  assert.match(await failure(log(ana, goal, null)), /where you are now/);
  assert.match(await failure(log(ben, goal, 50)), /not yours/);
  assert.match(
    await failure(log(ana, goal, 50, { p_photo_path: `${ben.id}/${goal.id}/x.jpg` })),
    /does not belong/,
  );

  now = await ok(log(ana, goal, 100));
  assert.equal(now.status, 'achieved');
  assert.ok(now.achieved_at);

  const updates = await updatesOf(ana, goal);
  assert.deepEqual(
    updates.map((row) => [Number(row.value), row.note]),
    [
      [42.5, 'Long run today'],
      [100, null],
    ],
  );

  // The circle sees progress, then the achievement in place of a second progress post.
  const seen = await posts(ben, goal);
  assert.deepEqual(
    seen.map((row) => [row.kind, row.goal_update_id]),
    [
      ['goal_progress', updates[0].id],
      ['goal_achieved', updates[1].id],
    ],
  );

  // Going past the target is more progress on an achieved goal.
  now = await ok(log(ana, goal, 110));
  assert.equal(now.status, 'achieved');
  assert.equal((await posts(ben, goal)).at(-1).kind, 'goal_progress');
});

test('taking an update back returns the number and withdraws the news', async () => {
  const goal = await create(ana, { p_circle_ids: [circle.id] });
  await ok(log(ana, goal, 60));
  await ok(log(ana, goal, 100));
  const [, last] = await updatesOf(ana, goal);
  assert.equal((await goalOf(ana, goal)).status, 'achieved');

  assert.match(
    await failure(ben.client.rpc('delete_goal_update', { p_update_id: last.id })),
    /not yours/,
  );
  const back = await ok(ana.client.rpc('delete_goal_update', { p_update_id: last.id }));
  assert.equal(back.status, 'active');
  assert.equal(back.achieved_at, null);
  assert.equal(Number(back.current_value), 60);
  assert.deepEqual(
    (await posts(ben, goal)).map((row) => row.kind),
    ['goal_progress'],
  );

  // With no updates left the number is back at the start.
  const [first] = await updatesOf(ana, goal);
  const empty = await ok(ana.client.rpc('delete_goal_update', { p_update_id: first.id }));
  assert.equal(Number(empty.current_value), 0);
  assert.deepEqual(await posts(ben, goal), []);
});

test('a goal can count down', async () => {
  const goal = await create(ana, { p_title: 'Weigh 72 kg', p_start_value: 80, p_target_value: 72, p_unit: 'kg' });
  assert.equal((await ok(log(ana, goal, 75))).status, 'active');
  assert.equal((await ok(log(ana, goal, 71.8))).status, 'achieved');
  assert.equal((await ok(log(ana, goal, 73))).status, 'active');
});

test('milestones are ticked off in any order, and the last one achieves the goal', async () => {
  const goal = await ok(ana.client.rpc('create_goal', { ...checklist, p_circle_ids: [circle.id] }));
  const [design, build, ship] = await milestonesOf(ana, goal);
  assert.deepEqual(
    [design, build, ship].map((row) => [row.title, row.position, row.completed_at]),
    [
      ['Design', 1, null],
      ['Build', 2, null],
      ['Ship', 3, null],
    ],
  );
  assert.match(await failure(log(ana, goal, 1)), /list of milestones/);
  assert.match(await failure(tick(ben, design)), /not yours/);

  await ok(tick(ana, build, true, { p_note: 'Done over the weekend' }));
  await ok(tick(ana, build)); // Again: nothing more happens.
  await ok(tick(ana, design));
  assert.equal((await goalOf(ana, goal)).status, 'active');
  let seen = await posts(ben, goal);
  assert.deepEqual(
    seen.map((row) => [row.kind, row.data]),
    [
      ['goal_progress', { done: 1, total: 3 }],
      ['goal_progress', { done: 2, total: 3 }],
    ],
  );
  const [update] = await updatesOf(ben, goal);
  assert.equal(update.milestone_id, build.id);
  assert.equal(update.note, 'Done over the weekend');

  const done = await ok(tick(ana, ship));
  assert.equal(done.status, 'achieved');
  seen = await posts(ben, goal);
  assert.deepEqual(seen.at(-1).kind, 'goal_achieved');
  assert.deepEqual(seen.at(-1).data, { done: 3, total: 3 });

  // Unticking reopens the goal and takes back what was posted about the tick.
  const reopened = await ok(tick(ana, ship, false));
  assert.equal(reopened.status, 'active');
  assert.deepEqual(
    (await posts(ben, goal)).map((row) => row.kind),
    ['goal_progress', 'goal_progress'],
  );
  assert.equal((await milestonesOf(ana, goal))[2].completed_at, null);
});

test('editing keeps what was done and works the standing out again', async () => {
  const goal = await ok(ana.client.rpc('create_goal', checklist));
  const [design, build, ship] = await milestonesOf(ana, goal);
  await ok(tick(ana, design));
  await ok(tick(ana, build));

  const change = (milestones, extra = {}) =>
    ana.client.rpc('update_goal', {
      p_goal_id: goal.id,
      p_title: 'Launch the new site',
      p_emoji: '🚀',
      p_color: 'grape',
      p_start_value: null,
      p_target_value: null,
      p_unit: null,
      p_milestones: milestones,
      p_deadline: '2027-03-01',
      p_circle_ids: [],
      ...extra,
    });

  // Reordered, one renamed, one added.
  let now = await ok(
    change([
      { id: build.id, title: 'Build it' },
      { id: design.id, title: 'Design' },
      { title: 'Test' },
      { id: ship.id, title: 'Ship' },
    ]),
  );
  assert.equal(now.title, 'Launch the new site');
  assert.equal(now.color, 'grape');
  assert.equal(now.deadline, '2027-03-01');
  assert.equal(now.status, 'active');
  assert.deepEqual(
    (await milestonesOf(ana, goal)).map((row) => [row.title, row.position, !!row.completed_at]),
    [
      ['Build it', 1, true],
      ['Design', 2, true],
      ['Test', 3, false],
      ['Ship', 4, false],
    ],
  );

  // Dropping every open milestone leaves only finished ones: achieved.
  now = await ok(
    change([
      { id: build.id, title: 'Build it' },
      { id: design.id, title: 'Design' },
    ]),
  );
  assert.equal(now.status, 'achieved');
  assert.equal((await updatesOf(ana, goal)).length, 2);

  // A numeric goal's target can move, which may reopen it.
  const run = await create(ana);
  await ok(log(ana, run, 100));
  const moved = await ok(
    ana.client.rpc('update_goal', {
      p_goal_id: run.id,
      p_title: 'Run 150 km',
      p_emoji: '🏃',
      p_color: 'coral',
      p_start_value: 0,
      p_target_value: 150,
      p_unit: 'km',
      p_milestones: null,
      p_deadline: null,
      p_circle_ids: [],
    }),
  );
  assert.equal(moved.status, 'active');
  assert.equal(Number(moved.current_value), 100);
  assert.match(await failure(change([{ title: 'x' }], { p_goal_id: run.id, p_target_value: 0 })), /./);
  assert.match(
    await failure(ben.client.rpc('update_goal', { ...numeric, p_goal_id: run.id, p_kind: undefined })),
    /./,
  );
});

test('a goal is seen only by its owner and the circles it is shared with', async () => {
  const goal = await ok(ana.client.rpc('create_goal', { ...checklist, p_circle_ids: [circle.id] }));
  const [design] = await milestonesOf(ana, goal);
  await ok(tick(ana, design, true, { p_note: 'Mockups' }));

  // Ben shares the circle; Cy is in none of Ana's circles.
  assert.equal((await goalOf(ben, goal)).title, 'Launch the site');
  assert.equal((await milestonesOf(ben, goal)).length, 3);
  assert.equal((await updatesOf(ben, goal)).length, 1);
  assert.equal(await goalOf(cy, goal), undefined);
  assert.deepEqual(await milestonesOf(cy, goal), []);
  assert.deepEqual(await updatesOf(cy, goal), []);

  // Ben sees the share with his circle, not that there may be others.
  const shares = await ok(ben.client.from('goal_shares').select('circle_id').eq('goal_id', goal.id));
  assert.deepEqual(shares, [{ circle_id: circle.id }]);

  // No one writes to the tables directly.
  await failure(ana.client.from('goals').update({ status: 'achieved' }).eq('id', goal.id));
  await failure(ana.client.from('goal_updates').insert({ goal_id: goal.id, user_id: ana.id, value: 1 }));
  await failure(ana.client.from('goal_milestones').delete().eq('goal_id', goal.id));

  // Unsharing hides the goal and its posts from the circle.
  const unshare = {
    p_goal_id: goal.id,
    p_title: checklist.p_title,
    p_emoji: checklist.p_emoji,
    p_color: checklist.p_color,
    p_start_value: null,
    p_target_value: null,
    p_unit: null,
    p_milestones: (await milestonesOf(ana, goal)).map(({ id, title }) => ({ id, title })),
    p_deadline: null,
    p_circle_ids: [],
  };
  assert.equal((await posts(ben, goal)).length, 1);
  await ok(ana.client.rpc('update_goal', unshare));
  assert.equal(await goalOf(ben, goal), undefined);
  assert.deepEqual(await posts(ben, goal), []);
  // The circle's feed no longer shows them to anyone, as with an unshared habit.
  assert.deepEqual(await posts(ana, goal), []);
});

test('achieving a goal tells circle mates once, even across two circles', async () => {
  const goal = await create(ana, { p_title: 'Read 12 books', p_emoji: '📚', p_target_value: 12, p_unit: 'books', p_circle_ids: [circle.id, other.id] });
  await ok(log(ana, goal, 12));

  const news = await ok(
    ben.client
      .from('notifications')
      .select('title, body, actor_id, goal_id, habit_id')
      .eq('type', 'friend_milestone')
      .eq('goal_id', goal.id),
  );
  assert.equal(news.length, 1);
  assert.equal(news[0].title, 'Ana achieved a goal');
  assert.match(news[0].body, /^📚 Read 12 books\. Cheer them on in (Goal getters|Second circle)\.$/);
  assert.equal(news[0].actor_id, ana.id);
  assert.equal(news[0].habit_id, null);

  // A reaction and a comment on the post reach Ana, naming the goal.
  const [event] = await posts(ben, goal);
  await ok(ben.client.rpc('toggle_reaction', { p_event_id: event.id, p_emoji: '🎉' }));
  await ok(ben.client.rpc('add_comment', { p_event_id: event.id, p_body: 'Brilliant' }));
  const mine = await ok(
    ana.client
      .from('notifications')
      .select('type, title, body, goal_id')
      .eq('goal_id', goal.id)
      .order('created_at'),
  );
  assert.deepEqual(mine, [
    { type: 'reaction', title: 'Ben reacted 🎉', body: '📚 Read 12 books: achieved', goal_id: goal.id },
    { type: 'comment', title: 'Ben commented', body: '📚 Read 12 books: Brilliant', goal_id: goal.id },
  ]);
});

test('a dropped goal takes no updates until it is picked up again', async () => {
  const goal = await create(ana);
  await ok(log(ana, goal, 30));
  const dropped = await ok(ana.client.rpc('set_goal_abandoned', { p_goal_id: goal.id, p_abandoned: true }));
  assert.equal(dropped.status, 'abandoned');
  assert.match(await failure(log(ana, goal, 40)), /Pick this goal up again/);
  assert.match(
    await failure(ben.client.rpc('set_goal_abandoned', { p_goal_id: goal.id, p_abandoned: false })),
    /not yours/,
  );

  const back = await ok(ana.client.rpc('set_goal_abandoned', { p_goal_id: goal.id, p_abandoned: false }));
  assert.equal(back.status, 'active');
  assert.equal((await ok(log(ana, goal, 100))).status, 'achieved');
  assert.match(
    await failure(ana.client.rpc('set_goal_abandoned', { p_goal_id: goal.id, p_abandoned: true })),
    /already achieved/,
  );
});

test('deleting a goal removes everything about it; leaving a circle unshares it', async () => {
  const goal = await create(ben, { p_circle_ids: [circle.id, other.id] });
  await ok(log(ben, goal, 10));
  assert.equal((await posts(ana, goal)).length, 1);

  await ok(ben.client.rpc('leave_circle', { p_circle_id: other.id }));
  const shares = await ok(ben.client.from('goal_shares').select('circle_id').eq('goal_id', goal.id));
  assert.deepEqual(shares, [{ circle_id: circle.id }]);
  assert.deepEqual(await posts(ana, goal, other.id), []);

  assert.match(await failure(ana.client.rpc('delete_goal', { p_goal_id: goal.id })), /not yours/);
  await ok(ben.client.rpc('delete_goal', { p_goal_id: goal.id }));
  assert.equal(await goalOf(ben, goal), undefined);
  assert.deepEqual(await updatesOf(ben, goal), []);
  assert.deepEqual(await posts(ana, goal), []);
});
