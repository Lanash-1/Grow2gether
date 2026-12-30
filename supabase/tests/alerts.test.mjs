import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { cleanUp, makeUser, ok, sql } from './helpers.mjs';

const TZ = 'Asia/Kolkata';

/** The date `offset` days from today in the test people's timezone, as YYYY-MM-DD. */
function day(offset = 0) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

/** The first date after today that falls on the ISO weekday (1 Monday to 7 Sunday). */
function next(weekday) {
  for (let offset = 1; offset <= 7; offset += 1) {
    const date = day(offset);
    if ((new Date(`${date}T00:00:00Z`).getUTCDay() || 7) === weekday) return date;
  }
  throw new Error('unreachable');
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

let ana, ben, cy, circle;

before(async () => {
  [ana, ben, cy] = await Promise.all(['Ana', 'Ben', 'Cy'].map((name) => makeUser(name)));
  circle = await ok(ana.client.rpc('create_circle', { p_name: 'Readers club' }));
  await ok(ben.client.rpc('join_circle', { p_code: circle.invite_code }));
});

after(cleanUp);

/** A person's notifications of one type, oldest first. */
const inbox = (user, type) =>
  ok(
    user.client
      .from('notifications')
      .select('title, body, actor_id, circle_id, habit_id, event_id')
      .eq('type', type)
      .order('created_at'),
  );

/**
 * Runs the alert job for one person, for the minute ending at `time` today in
 * their timezone. Returns how many alerts it wrote.
 */
const alertsAt = (user, time) =>
  Number(
    sql(`
      select private.send_due_alerts(
        (timestamp '${day()} ${time}' at time zone '${TZ}') - interval '1 minute',
        timestamp '${day()} ${time}' at time zone '${TZ}',
        '${user.id}'
      ) as sent
    `)[0].sent,
  );

const habit = (user, changes = {}) => ok(user.client.rpc('create_habit', { ...base, ...changes }));
const checkIn = (user, target) =>
  ok(user.client.rpc('check_in', { p_habit_id: target.id, p_date: day() }));
const undo = (user, target) =>
  ok(user.client.rpc('undo_check_in', { p_habit_id: target.id, p_date: day() }));
const forget = (user, type) =>
  sql(`delete from public.notifications where user_id = '${user.id}' and type = '${type}'`);

/** Gives a habit a run of completed days ending yesterday. */
function backfill(user, target, days) {
  const rows = Array.from(
    { length: days },
    (_, i) => `('${target.id}', '${user.id}', '${day(-(i + 1))}', 1, true)`,
  );
  sql(`
    update public.habits set start_date = '${day(-days)}' where id = '${target.id}';
    insert into public.checkins (habit_id, user_id, local_date, value, completed)
    values ${rows.join(', ')};
  `);
}

test('lists read naturally', () => {
  const [row] = sql(`
    select
      private.list_of(array['A']) as one,
      private.list_of(array['A', 'B']) as two,
      private.list_of(array['A', 'B', 'C']) as three,
      private.list_of(array['A', 'B', 'C', 'D', 'E']) as five
  `);
  assert.deepEqual(row, {
    one: 'A',
    two: 'A and B',
    three: 'A, B and C',
    five: 'A, B, C and 2 more',
  });
});

test('a reminder goes out at its time, while the habit is still open', async () => {
  const read = await habit(ana, { p_reminder_times: ['07:30', '18:00'] });

  assert.equal(alertsAt(ana, '07:29'), 0);
  assert.equal(alertsAt(ana, '07:30'), 1);
  assert.equal(alertsAt(ana, '07:31'), 0);
  assert.deepEqual(await inbox(ana, 'reminder'), [
    {
      title: '📚 Read',
      body: 'Still open today. Check in when it is done.',
      actor_id: null,
      circle_id: null,
      habit_id: read.id,
      event_id: null,
    },
  ]);

  // Done: the evening reminder has nothing to say.
  await checkIn(ana, read);
  assert.equal(alertsAt(ana, '18:00'), 0);

  // Open again, but reminders switched off: nothing is written at all.
  await undo(ana, read);
  await ok(ana.client.rpc('update_settings', { p_muted_types: ['reminder'] }));
  assert.equal(alertsAt(ana, '18:00'), 0);
  await ok(ana.client.rpc('update_settings', { p_muted_types: [] }));
  assert.equal(alertsAt(ana, '18:00'), 1);

  await ok(ana.client.rpc('set_habit_archived', { p_habit_id: read.id, p_archived: true }));
  assert.equal(alertsAt(ana, '18:00'), 0);
});

test('a habit a few times a week presses only when the week is running out', async () => {
  const gym = await habit(cy, {
    p_title: 'Gym',
    p_emoji: '💪',
    p_schedule_type: 'weekly',
    p_times_per_week: 2,
  });
  const needed = (date) =>
    sql(`select private.habit_needed_on('${gym.id}', '${date}') as needed`)[0].needed;

  // Two to go: Friday leaves a day to spare, Saturday does not.
  assert.equal(needed(next(5)), false);
  assert.equal(needed(next(6)), true);
  assert.equal(needed(next(7)), true);
  await ok(cy.client.rpc('set_habit_archived', { p_habit_id: gym.id, p_archived: true }));
});

test('the end-of-day summary lists what is still open, once', async () => {
  const read = await habit(ben);
  const water = await habit(ben, { p_title: 'Water', p_emoji: '💧' });
  const run = await habit(ben, { p_title: 'Run', p_emoji: '🏃' });
  await checkIn(ben, run);

  assert.equal(alertsAt(ben, '19:59'), 0);
  assert.equal(alertsAt(ben, '20:00'), 1);
  assert.deepEqual(await inbox(ben, 'end_of_day'), [
    {
      title: '2 habits still open today',
      body: '📚 Read and 💧 Water',
      actor_id: null,
      circle_id: null,
      habit_id: null,
      event_id: null,
    },
  ]);
  // Not twice in one evening.
  assert.equal(alertsAt(ben, '20:00'), 0);

  // The person picks the time.
  forget(ben, 'end_of_day');
  await ok(ben.client.rpc('update_settings', { p_end_of_day_time: '21:15' }));
  await checkIn(ben, water);
  assert.equal(alertsAt(ben, '20:00'), 0);
  assert.equal(alertsAt(ben, '21:15'), 1);
  const [single] = await inbox(ben, 'end_of_day');
  assert.equal(single.title, '1 habit still open today');
  assert.equal(single.body, '📚 Read');
  assert.equal(single.habit_id, read.id);

  // Everything done: nothing to send.
  forget(ben, 'end_of_day');
  await checkIn(ben, read);
  assert.equal(alertsAt(ben, '21:15'), 0);

  for (const target of [read, water, run]) {
    await ok(ben.client.rpc('set_habit_archived', { p_habit_id: target.id, p_archived: true }));
  }
});

test('a streak of three or more is flagged at ten at night if today is still open', async () => {
  const read = await habit(cy);
  const water = await habit(cy, { p_title: 'Water', p_emoji: '💧' });
  backfill(cy, read, 4);
  backfill(cy, water, 2);

  assert.equal(alertsAt(cy, '21:59'), 0);
  assert.equal(alertsAt(cy, '22:00'), 1);
  assert.deepEqual(await inbox(cy, 'streak_at_risk'), [
    {
      title: '4-day streak at risk',
      body: '📚 Read is still open today.',
      actor_id: null,
      circle_id: null,
      habit_id: read.id,
      event_id: null,
    },
  ]);
  assert.equal(alertsAt(cy, '22:00'), 0);

  // Two at risk are one message, longest run first.
  forget(cy, 'streak_at_risk');
  sql(`
    insert into public.checkins (habit_id, user_id, local_date, value, completed)
    values ('${water.id}', '${cy.id}', '${day(-3)}', 1, true)
  `);
  assert.equal(alertsAt(cy, '22:00'), 1);
  const [both] = await inbox(cy, 'streak_at_risk');
  assert.equal(both.title, '2 streaks at risk');
  assert.equal(both.body, 'Still open today: 📚 Read and 💧 Water');
  assert.equal(both.habit_id, null);

  // Done today: safe.
  forget(cy, 'streak_at_risk');
  await checkIn(cy, read);
  await checkIn(cy, water);
  assert.equal(alertsAt(cy, '22:00'), 0);

  for (const target of [read, water]) {
    await ok(cy.client.rpc('set_habit_archived', { p_habit_id: target.id, p_archived: true }));
  }
});

test('reactions and comments reach the person whose post it is', async () => {
  const run = await habit(ana, { p_title: 'Run', p_emoji: '🏃', p_circle_ids: [circle.id] });
  await checkIn(ana, run);
  const [event] = await ok(
    ana.client.from('feed_events').select('id').eq('habit_id', run.id).eq('kind', 'checkin'),
  );
  const react = (user, emoji) =>
    ok(user.client.rpc('toggle_reaction', { p_event_id: event.id, p_emoji: emoji }));
  const say = (user, body) =>
    ok(user.client.rpc('add_comment', { p_event_id: event.id, p_body: body }));

  // One notification per person per post, however the reaction changes.
  await react(ben, '🔥');
  await react(ben, '🔥');
  await react(ben, '🔥');
  await react(ben, '👏');
  await react(ana, '🎉');
  assert.deepEqual(await inbox(ana, 'reaction'), [
    {
      title: 'Ben reacted 🔥',
      body: '🏃 Run',
      actor_id: ben.id,
      circle_id: circle.id,
      habit_id: run.id,
      event_id: event.id,
    },
  ]);
  assert.deepEqual(await inbox(ben, 'reaction'), []);

  await say(ben, 'Nice one');
  await say(ben, 'x'.repeat(200));
  await say(ana, 'Thanks');
  const comments = await inbox(ana, 'comment');
  assert.deepEqual(
    comments.map((row) => [row.title, row.body, row.actor_id, row.event_id]),
    [
      ['Ben commented', '🏃 Run: Nice one', ben.id, event.id],
      ['Ben commented', `🏃 Run: ${'x'.repeat(139)}…`, ben.id, event.id],
    ],
  );
  assert.deepEqual(await inbox(ben, 'comment'), []);

  // Taking the check-in back takes the post, and what was said about it, away.
  await undo(ana, run);
  assert.deepEqual(await inbox(ana, 'reaction'), []);
  assert.deepEqual(await inbox(ana, 'comment'), []);
  await ok(ana.client.rpc('set_habit_archived', { p_habit_id: run.id, p_archived: true }));
});

test('a streak milestone reaches circle mates once, even across two circles', async () => {
  const second = await ok(ana.client.rpc('create_circle', { p_name: 'Runners' }));
  await ok(ben.client.rpc('join_circle', { p_code: second.invite_code }));
  const run = await habit(ana, {
    p_title: 'Run',
    p_emoji: '🏃',
    p_circle_ids: [circle.id, second.id],
  });
  backfill(ana, run, 6);
  await checkIn(ana, run);

  const news = await inbox(ben, 'friend_milestone');
  assert.equal(news.length, 1);
  assert.equal(news[0].title, 'Ana hit a 7-day streak');
  assert.match(news[0].body, /^🏃 Run\. Cheer them on in (Readers club|Runners)\.$/);
  assert.equal(news[0].actor_id, ana.id);
  assert.equal(news[0].habit_id, run.id);
  assert.deepEqual(await inbox(ana, 'friend_milestone'), []);
});

test('joining reaches everyone already in the circle', async () => {
  forget(ana, 'member_joined');
  forget(ben, 'member_joined');
  await ok(cy.client.rpc('join_circle', { p_code: circle.invite_code }));

  for (const user of [ana, ben]) {
    const [row, ...rest] = await inbox(user, 'member_joined');
    assert.deepEqual(rest, []);
    assert.equal(row.title, 'Cy joined Readers club');
    assert.equal(row.body, 'Say hi and cheer them on.');
    assert.equal(row.actor_id, cy.id);
    assert.equal(row.circle_id, circle.id);
    assert.ok(row.event_id);
  }
  assert.deepEqual(await inbox(cy, 'member_joined'), []);
});

test('the dispatcher is asked to run once per transaction', () => {
  const [row] = sql(`
    select private.kick_dispatcher();
    select private.kick_dispatcher();
    select count(*) as queued from net.http_request_queue where xmin = pg_current_xact_id()::xid;
  `);
  assert.equal(Number(row.queued), 1);
  // The next transaction asks again.
  const [later] = sql(`
    select private.kick_dispatcher();
    select count(*) as queued from net.http_request_queue where xmin = pg_current_xact_id()::xid;
  `);
  assert.equal(Number(later.queued), 1);
});
