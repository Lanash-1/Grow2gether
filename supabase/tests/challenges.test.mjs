import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { cleanUp, failure, makeUser, ok, sql } from './helpers.mjs';

const TZ = 'Asia/Kolkata';

/** The date `offset` days from today in the test people's timezone, as YYYY-MM-DD. */
function day(offset = 0) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

let ana, ben, cy, dee, circle;

const steps = () => ({
  p_circle_id: circle.id,
  p_title: '10k steps',
  p_emoji: '🚶',
  p_color: 'grape',
  p_kind: 'count',
  p_target: 10000,
  p_unit: 'steps',
  p_schedule_type: 'daily',
  p_weekdays: null,
  p_times_per_week: null,
  p_start_date: null,
  p_end_date: null,
});

before(async () => {
  [ana, ben, cy, dee] = await Promise.all(
    ['Ana', 'Ben', 'Cy', 'Dee'].map((name) => makeUser(name)),
  );
  circle = await ok(ana.client.rpc('create_circle', { p_name: 'Walkers' }));
  await ok(ben.client.rpc('join_circle', { p_code: circle.invite_code }));
  await ok(cy.client.rpc('join_circle', { p_code: circle.invite_code }));
});

after(cleanUp);

const start = (user, changes = {}) =>
  user.client.rpc('create_challenge', { ...steps(), ...changes });
const join = (user, challenge) =>
  user.client.rpc('join_challenge', { p_challenge_id: challenge.id });
const leave = (user, challenge) =>
  user.client.rpc('leave_challenge', { p_challenge_id: challenge.id });
const remove = (user, challenge) =>
  user.client.rpc('delete_challenge', { p_challenge_id: challenge.id });
/** The habits taking part in a challenge, as `user` sees them. */
const participants = async (user, challenge) =>
  (
    await ok(
      user.client.from('habits').select('owner_id').eq('challenge_id', challenge.id),
    )
  )
    .map((row) => row.owner_id)
    .sort();
const habitOf = async (user, id) =>
  (await ok(user.client.from('habits').select('*').eq('id', id)))[0];
const sharesOf = async (user, id) =>
  (await ok(user.client.from('habit_shares').select('circle_id').eq('habit_id', id)))
    .map((row) => row.circle_id)
    .sort();
/** The posts about a challenge, oldest first, as `user` sees them. */
const posts = async (user, challenge) =>
  (
    await ok(
      user.client
        .from('feed_events')
        .select('kind, actor_id')
        .eq('challenge_id', challenge.id)
        .order('created_at'),
    )
  ).map((row) => `${row.kind}:${row.actor_id}`);
const inbox = (user, type) =>
  ok(
    user.client
      .from('notifications')
      .select('title, body, actor_id, circle_id, habit_id, challenge_id')
      .eq('type', type)
      .order('created_at'),
  );
const checkIn = (user, target, value = null) =>
  ok(user.client.rpc('check_in', { p_habit_id: target.id, p_date: day(), p_value: value }));
/** What `update_habit` takes to leave a habit as it is, with changes on top. */
const edit = (user, target, changes) =>
  user.client.rpc('update_habit', {
    p_habit_id: target.id,
    p_title: target.title,
    p_emoji: target.emoji,
    p_color: target.color,
    p_kind: target.kind,
    p_target: target.target,
    p_unit: target.unit,
    p_schedule_type: target.schedule_type,
    p_weekdays: target.weekdays,
    p_times_per_week: target.times_per_week,
    p_reminder_times: target.reminder_times,
    p_circle_ids: [circle.id],
    ...changes,
  });

test('starting a challenge enrols its starter and tells the circle', async () => {
  const challenge = await ok(start(ana));
  assert.equal(challenge.start_date, day());
  assert.equal(challenge.created_by, ana.id);

  // Ana has a habit with the challenge's definition, shared with the circle.
  const [mine] = await ok(
    ana.client.from('habits').select('*').eq('challenge_id', challenge.id),
  );
  assert.deepEqual(
    [mine.title, mine.emoji, mine.kind, Number(mine.target), mine.unit, mine.schedule_type],
    ['10k steps', '🚶', 'count', 10000, 'steps', 'daily'],
  );
  assert.equal(mine.start_date, day());
  assert.deepEqual(await sharesOf(ana, mine.id), [circle.id]);

  assert.deepEqual(await posts(ben, challenge), [`challenge_created:${ana.id}`]);
  assert.deepEqual(await inbox(ben, 'new_challenge'), [
    {
      title: 'Ana started a challenge',
      body: '🚶 10k steps. Join in Walkers.',
      actor_id: ana.id,
      circle_id: circle.id,
      habit_id: null,
      challenge_id: challenge.id,
    },
  ]);
  assert.deepEqual(await inbox(ana, 'new_challenge'), []);

  // People outside the circle see nothing of it and cannot start one in it.
  assert.deepEqual(await ok(dee.client.from('challenges').select('id')), []);
  assert.match(await failure(start(dee)), /circle you are in/);
  await ok(remove(ana, challenge));
});

test('members join once, each with a habit of their own', async () => {
  const challenge = await ok(start(ana));
  const first = await ok(join(ben, challenge));
  const again = await ok(join(ben, challenge));
  assert.equal(again.id, first.id);
  assert.equal(first.owner_id, ben.id);

  assert.deepEqual(await participants(cy, challenge), [ana.id, ben.id].sort());
  assert.deepEqual(await posts(cy, challenge), [
    `challenge_created:${ana.id}`,
    `challenge_joined:${ben.id}`,
  ]);
  assert.match(await failure(join(dee, challenge)), /not available/);
  await ok(remove(ana, challenge));
});

test('a challenge can start later; its habits wait for the first day', async () => {
  const challenge = await ok(start(ana, { p_start_date: day(3), p_end_date: day(10) }));
  const mine = await ok(join(ben, challenge));
  assert.equal(mine.start_date, day(3));

  assert.match(await failure(start(ana, { p_start_date: day(-1) })), /in the past/);
  assert.match(
    await failure(start(ana, { p_start_date: day(5), p_end_date: day(4) })),
    /before the first/,
  );
  assert.match(await failure(start(ana, { p_end_date: day(400) })), /up to a year/);
  await ok(remove(ana, challenge));
});

test('while it runs, a challenge habit keeps its definition and its circle', async () => {
  const challenge = await ok(start(ana));
  const mine = await ok(join(ben, challenge));

  const changed = await ok(
    edit(ben, mine, {
      p_title: 'Something easier',
      p_target: 5,
      p_schedule_type: 'weekly',
      p_times_per_week: 1,
      p_reminder_times: ['19:00'],
      p_circle_ids: [],
    }),
  );
  assert.deepEqual(
    [changed.title, Number(changed.target), changed.schedule_type, changed.reminder_times],
    ['10k steps', 10000, 'daily', ['19:00:00']],
  );
  assert.deepEqual(await sharesOf(ben, mine.id), [circle.id]);

  // Once it has ended, the habit is its owner's to change.
  await ok(ana.client.rpc('end_challenge', { p_challenge_id: challenge.id }));
  const freed = await ok(edit(ben, mine, { p_title: 'Evening walk', p_circle_ids: [] }));
  assert.equal(freed.title, 'Evening walk');
  assert.deepEqual(await sharesOf(ben, mine.id), []);
  assert.match(await failure(join(cy, challenge)), /has ended/);
  await ok(remove(ana, challenge));
});

test('leaving archives the habit; archiving the habit is leaving', async () => {
  const challenge = await ok(start(ana));
  const bens = await ok(join(ben, challenge));
  const cys = await ok(join(cy, challenge));

  await ok(leave(ben, challenge));
  const left = await habitOf(ben, bens.id);
  assert.equal(left.challenge_id, null);
  assert.ok(left.archived_at);

  await ok(cy.client.rpc('set_habit_archived', { p_habit_id: cys.id, p_archived: true }));
  assert.equal((await habitOf(cy, cys.id)).challenge_id, null);

  assert.deepEqual(await participants(ana, challenge), [ana.id]);
  assert.deepEqual(await posts(ana, challenge), [`challenge_created:${ana.id}`]);
  assert.match(await failure(leave(ben, challenge)), /not taking part/);

  // Joining again starts afresh.
  const fresh = await ok(join(ben, challenge));
  assert.notEqual(fresh.id, bens.id);
  await ok(remove(ana, challenge));
});

test('whoever started it, or the circle owner, manages a challenge', async () => {
  const challenge = await ok(start(ben));
  const anas = await ok(join(ana, challenge));
  const rename = (user) =>
    user.client.rpc('update_challenge', {
      p_challenge_id: challenge.id,
      p_title: '12k steps',
      p_emoji: '🥾',
      p_color: 'leaf',
      p_end_date: day(30),
    });

  assert.match(await failure(rename(cy)), /started the challenge or the circle owner/);
  assert.match(await failure(remove(cy, challenge)), /started the challenge or the circle owner/);

  // The new name reaches everyone's habit.
  const renamed = await ok(rename(ben));
  assert.deepEqual([renamed.title, renamed.end_date], ['12k steps', day(30)]);
  const mine = await habitOf(ana, anas.id);
  assert.deepEqual([mine.title, mine.emoji, mine.color], ['12k steps', '🥾', 'leaf']);
  assert.match(
    await failure(
      ben.client.rpc('update_challenge', {
        p_challenge_id: challenge.id,
        p_title: '12k steps',
        p_emoji: '🥾',
        p_color: 'leaf',
        p_end_date: day(-1),
      }),
    ),
    /in the past/,
  );

  // Ana owns the circle. Deleting leaves each person their habit.
  await ok(remove(ana, challenge));
  assert.deepEqual(await ok(ana.client.from('challenges').select('id').eq('id', challenge.id)), []);
  assert.equal((await habitOf(ana, anas.id)).challenge_id, null);
  assert.equal((await habitOf(ana, anas.id)).archived_at, null);
});

test('the last one still to finish today is told, once', async () => {
  const challenge = await ok(start(ana, { p_kind: 'check', p_target: null, p_unit: null }));
  const [anas] = await ok(
    ana.client.from('habits').select('*').eq('challenge_id', challenge.id),
  );
  const bens = await ok(join(ben, challenge));
  const cys = await ok(join(cy, challenge));

  await checkIn(ana, anas);
  assert.deepEqual(await inbox(cy, 'last_one_pending'), []);
  assert.deepEqual(await inbox(ben, 'last_one_pending'), []);

  await checkIn(ben, bens);
  assert.deepEqual(await inbox(cy, 'last_one_pending'), [
    {
      title: 'You are the last one today',
      body: '🚶 10k steps: everyone else in Walkers has finished.',
      actor_id: ben.id,
      circle_id: circle.id,
      habit_id: cys.id,
      challenge_id: challenge.id,
    },
  ]);

  // Ben undoing and finishing again does not repeat it.
  await ok(ben.client.rpc('undo_check_in', { p_habit_id: bens.id, p_date: day() }));
  await checkIn(ben, bens);
  assert.equal((await inbox(cy, 'last_one_pending')).length, 1);
  assert.deepEqual(await inbox(ben, 'last_one_pending'), []);
  await ok(remove(ana, challenge));
});

test('leaving the circle is leaving its challenges, and the habit stays', async () => {
  const challenge = await ok(start(ana));
  const cys = await ok(join(cy, challenge));
  await ok(cy.client.rpc('leave_circle', { p_circle_id: circle.id }));

  const kept = await habitOf(cy, cys.id);
  assert.equal(kept.challenge_id, null);
  assert.equal(kept.archived_at, null);
  assert.deepEqual(await participants(ana, challenge), [ana.id]);

  // Having started a challenge gives no say over it from outside the circle.
  const bens = await ok(start(ben, { p_title: 'Stretch' }));
  await ok(ben.client.rpc('leave_circle', { p_circle_id: circle.id }));
  assert.match(await failure(remove(ben, bens)), /started the challenge or the circle owner/);
  assert.equal(
    sql(`select created_by from public.challenges where id = '${bens.id}'`)[0].created_by,
    ben.id,
  );
});
