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

/** ISO weekday (1 = Monday) of a YYYY-MM-DD date. */
function isoWeekday(date) {
  return new Date(`${date}T00:00:00Z`).getUTCDay() || 7;
}

const base = {
  p_title: 'Read',
  p_emoji: '📚',
  p_color: 'sky',
  p_kind: 'check',
  p_target: null,
  p_unit: null,
  p_schedule_type: 'daily',
  p_weekdays: null,
  p_times_per_week: null,
  p_reminder_times: [],
  p_circle_ids: [],
};

let ana, ben, cy, shared, other, habit;

before(async () => {
  [ana, ben, cy] = await Promise.all([makeUser('Ana'), makeUser('Ben'), makeUser('Cy')]);
  shared = await ok(ana.client.rpc('create_circle', { p_name: 'Shared' }));
  other = await ok(ana.client.rpc('create_circle', { p_name: 'Other' }));
  await ok(ben.client.rpc('join_circle', { p_code: shared.invite_code }));
  await ok(cy.client.rpc('join_circle', { p_code: other.invite_code }));

  habit = await ok(
    ana.client.rpc('create_habit', {
      ...base,
      p_title: '  Read 20 pages ',
      p_reminder_times: ['21:00', '07:30', '21:00'],
      p_circle_ids: [shared.id],
    }),
  );
});

after(cleanUp);

test('creating a habit tidies its fields and starts it today', () => {
  assert.equal(habit.title, 'Read 20 pages');
  assert.equal(habit.owner_id, ana.id);
  assert.equal(habit.start_date, day());
  assert.deepEqual(habit.reminder_times, ['07:30:00', '21:00:00']);
  assert.equal(habit.archived_at, null);
});

test('a habit must be well formed', async () => {
  const create = (changes) => ana.client.rpc('create_habit', { ...base, ...changes });
  await failure(create({ p_title: '   ' }));
  await failure(create({ p_kind: 'count' })); // no target
  await failure(create({ p_target: 5 })); // target on a check habit
  await failure(create({ p_schedule_type: 'weekdays', p_weekdays: [] }));
  await failure(create({ p_schedule_type: 'weekdays', p_weekdays: [0, 8] }));
  await failure(create({ p_schedule_type: 'weekly' })); // no times per week
  await failure(create({ p_schedule_type: 'weekly', p_times_per_week: 8 }));
});

test('a habit can only be shared with circles its owner is in', async () => {
  const stranger = await ok(cy.client.rpc('create_circle', { p_name: 'Not Ana\'s' }));
  assert.match(
    await failure(ana.client.rpc('create_habit', { ...base, p_circle_ids: [stranger.id] })),
    /circles you are in/,
  );
});

test('a habit is visible to its owner and to the circles it is shared with', async () => {
  const seenBy = async (user) =>
    (await ok(user.client.from('habits').select('id').eq('id', habit.id))).length;
  assert.equal(await seenBy(ana), 1);
  assert.equal(await seenBy(ben), 1); // in the shared circle
  assert.equal(await seenBy(cy), 0); // in a circle of Ana's, but not the one shared with

  // Ben learns the habit is shared with his circle, and nothing about other circles.
  await ok(ana.client.rpc('update_habit', { p_habit_id: habit.id, ...base, p_title: 'Read 20 pages', p_circle_ids: [shared.id, other.id] }));
  const shares = await ok(ben.client.from('habit_shares').select('circle_id').eq('habit_id', habit.id));
  assert.deepEqual(shares.map((s) => s.circle_id), [shared.id]);
  assert.equal(await seenBy(cy), 1);
  await ok(ana.client.rpc('update_habit', { p_habit_id: habit.id, ...base, p_title: 'Read 20 pages', p_circle_ids: [shared.id] }));
  assert.equal(await seenBy(cy), 0);
});

test('checking in works for today, and again replaces what was recorded', async () => {
  const first = await ok(ana.client.rpc('check_in', { p_habit_id: habit.id, p_date: day() }));
  assert.equal(first.completed, true);
  assert.equal(first.backfilled, false);
  assert.equal(first.note, null);

  const second = await ok(
    ana.client.rpc('check_in', { p_habit_id: habit.id, p_date: day(), p_note: '  Chapter 3  ' }),
  );
  assert.equal(second.id, first.id);
  assert.equal(second.note, 'Chapter 3');

  const seen = await ok(ben.client.from('checkins').select('note').eq('habit_id', habit.id));
  assert.deepEqual(seen, [{ note: 'Chapter 3' }]);
  assert.deepEqual(await ok(cy.client.from('checkins').select('id').eq('habit_id', habit.id)), []);
});

test('check-ins are refused for the future, the further past and before the habit began', async () => {
  const on = (date) => ana.client.rpc('check_in', { p_habit_id: habit.id, p_date: date });
  assert.match(await failure(on(day(1))), /today or yesterday/);
  assert.match(await failure(on(day(-2))), /today or yesterday/);
  assert.match(await failure(on(day(-1))), /did not exist yet/);
});

test('a check-in for yesterday is marked as added late', async () => {
  sql(`update public.habits set start_date = start_date - 7 where id = '${habit.id}'`);
  const late = await ok(ana.client.rpc('check_in', { p_habit_id: habit.id, p_date: day(-1) }));
  assert.equal(late.backfilled, true);
});

test('only the owner can check in, change or archive a habit', async () => {
  assert.match(await failure(ben.client.rpc('check_in', { p_habit_id: habit.id, p_date: day() })), /not yours/);
  assert.match(await failure(ben.client.rpc('update_habit', { p_habit_id: habit.id, ...base })), /not yours/);
  assert.match(await failure(ben.client.rpc('set_habit_archived', { p_habit_id: habit.id, p_archived: true })), /not yours/);
  await failure(ben.client.from('habits').update({ title: 'Hacked' }).eq('id', habit.id));
  await failure(ben.client.from('checkins').delete().eq('habit_id', habit.id));
  await failure(ben.client.from('checkins').insert({ habit_id: habit.id, user_id: ben.id, local_date: day() }));
  await failure(ben.client.from('habit_shares').insert({ habit_id: habit.id, circle_id: shared.id }));
});

test('a count habit is complete once the amount reaches the target', async () => {
  const water = await ok(
    ana.client.rpc('create_habit', { ...base, p_title: 'Water', p_kind: 'count', p_target: 8, p_unit: 'glasses' }),
  );
  const amount = (value) => ana.client.rpc('check_in', { p_habit_id: water.id, p_date: day(), p_value: value });
  assert.match(await failure(amount(null)), /amount/);
  assert.match(await failure(amount(0)), /amount/);
  assert.equal((await ok(amount(3))).completed, false);
  const full = await ok(amount(8));
  assert.equal(full.completed, true);
  assert.equal(full.value, 8);
});

test('a weekday habit only takes check-ins on its days', async () => {
  const today = isoWeekday(day());
  const notToday = (today % 7) + 1;
  const gym = await ok(
    ana.client.rpc('create_habit', { ...base, p_title: 'Gym', p_schedule_type: 'weekdays', p_weekdays: [notToday] }),
  );
  assert.match(await failure(ana.client.rpc('check_in', { p_habit_id: gym.id, p_date: day() })), /not scheduled/);
  await ok(ana.client.rpc('update_habit', { p_habit_id: gym.id, ...base, p_title: 'Gym', p_schedule_type: 'weekdays', p_weekdays: [today, notToday, today] }));
  await ok(ana.client.rpc('check_in', { p_habit_id: gym.id, p_date: day() }));
});

test('a check-in can be undone on the day it was made, not later', async () => {
  const args = { p_habit_id: habit.id, p_date: day() };
  await ok(ana.client.rpc('undo_check_in', args));
  assert.deepEqual(await ok(ana.client.from('checkins').select('id').eq('habit_id', habit.id).eq('local_date', day())), []);
  await ok(ana.client.rpc('undo_check_in', args)); // nothing to undo is fine

  // Yesterday's late entry was made today, so it can still go...
  await ok(ana.client.rpc('check_in', args));
  // ...but one made on an earlier day cannot.
  sql(`update public.checkins set created_at = created_at - interval '2 days' where habit_id = '${habit.id}' and local_date = '${day(-1)}'`);
  assert.match(await failure(ana.client.rpc('undo_check_in', { p_habit_id: habit.id, p_date: day(-1) })), /day it was made/);
});

test('an archived habit takes no check-ins until it is restored', async () => {
  const archived = await ok(ana.client.rpc('set_habit_archived', { p_habit_id: habit.id, p_archived: true }));
  assert.notEqual(archived.archived_at, null);
  assert.match(await failure(ana.client.rpc('check_in', { p_habit_id: habit.id, p_date: day() })), /archived/);
  const restored = await ok(ana.client.rpc('set_habit_archived', { p_habit_id: habit.id, p_archived: false }));
  assert.equal(restored.archived_at, null);
});

test('check-in photos are private to the owner and the circles the habit is shared with', async () => {
  const bucket = (user) => user.client.storage.from('checkin-photos');
  const jpeg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' });
  const path = `${ana.id}/${habit.id}/test.jpg`;

  await failure(bucket(ben).upload(path, jpeg, { contentType: 'image/jpeg' })); // not his folder
  await ok(bucket(ana).upload(path, jpeg, { contentType: 'image/jpeg' }));

  assert.match(
    await failure(ana.client.rpc('check_in', { p_habit_id: habit.id, p_date: day(), p_photo_path: `${ben.id}/${habit.id}/x.jpg` })),
    /does not belong/,
  );
  const withPhoto = await ok(ana.client.rpc('check_in', { p_habit_id: habit.id, p_date: day(), p_photo_path: path }));
  assert.equal(withPhoto.photo_path, path);

  await ok(bucket(ana).createSignedUrl(path, 60));
  await ok(bucket(ben).createSignedUrl(path, 60)); // shared circle
  await failure(bucket(cy).createSignedUrl(path, 60)); // not shared with his circle
  await failure(bucket(ben).remove([path]).then((r) => (r.data?.length ? { data: r.data, error: null } : { data: null, error: { message: 'nothing removed' } })));
  await ok(bucket(ana).remove([path]));
});

test('leaving a circle takes the leaver\'s shared habits out of it', async () => {
  const mine = await ok(ben.client.rpc('create_habit', { ...base, p_title: 'Ben runs', p_circle_ids: [shared.id] }));
  assert.equal((await ok(ana.client.from('habits').select('id').eq('id', mine.id))).length, 1);
  await ok(ben.client.rpc('leave_circle', { p_circle_id: shared.id }));
  assert.equal((await ok(ana.client.from('habits').select('id').eq('id', mine.id))).length, 0);
  assert.equal((await ok(ben.client.from('habits').select('id').eq('id', habit.id))).length, 0);
});

test('a person can have at most 50 active habits', async () => {
  sql(`insert into public.habits (owner_id, title, start_date)
       select '${cy.id}', 'Habit ' || n, current_date from generate_series(1, 50) n`);
  assert.match(await failure(cy.client.rpc('create_habit', base)), /at most 50/);
});
