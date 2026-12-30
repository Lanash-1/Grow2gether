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

const base = {
  p_title: 'Run',
  p_emoji: '🏃',
  p_color: 'coral',
  p_kind: 'check',
  p_target: null,
  p_unit: null,
  p_schedule_type: 'daily',
  p_weekdays: null,
  p_times_per_week: null,
  p_reminder_times: [],
  p_circle_ids: [],
};

let ana, ben, cy, dee, eve, circle, solo, run;

/**
 * A person's inbox, oldest first. Without the news that people joined the
 * circle in `before`, which alerts.test.mjs covers.
 */
const inbox = (user) =>
  ok(
    user.client
      .from('notifications')
      .select('id, type, title, body, actor_id, circle_id, habit_id, nudge_id, read_at, push_state, push_note')
      .neq('type', 'member_joined')
      .order('created_at'),
  );

const nudge = (user, habit, message, circleId = circle.id) =>
  user.client.rpc('send_nudge', { p_habit_id: habit.id, p_circle_id: circleId, p_message: message });

const habitFor = (overrides) =>
  ok(ana.client.rpc('create_habit', { ...base, p_circle_ids: [circle.id], ...overrides }));

before(async () => {
  [ana, ben, cy, dee, eve] = await Promise.all(
    ['Ana', 'Ben', 'Cy', 'Dee', 'Eve'].map((name) => makeUser(name)),
  );
  circle = await ok(ana.client.rpc('create_circle', { p_name: 'Nudgers' }));
  solo = await ok(ana.client.rpc('create_circle', { p_name: 'Solo' }));
  for (const user of [ben, cy, dee, eve]) {
    await ok(user.client.rpc('join_circle', { p_code: circle.invite_code }));
  }
  run = await habitFor({});
});

after(cleanUp);

test('everyone starts with default preferences, which only they can read', async () => {
  const mine = await ok(ana.client.from('user_settings').select('*'));
  assert.equal(mine.length, 1);
  assert.equal(mine[0].user_id, ana.id);
  assert.deepEqual(mine[0].muted_types, []);
  assert.equal(mine[0].quiet_hours, true);
  assert.equal(mine[0].quiet_start, '22:30:00');
  assert.equal(mine[0].quiet_end, '07:00:00');
  assert.equal(mine[0].end_of_day_time, '20:00:00');
  await failure(ana.client.from('user_settings').update({ quiet_hours: false }).eq('user_id', ana.id));
});

test('preferences change one part at a time', async () => {
  const set = (args) => ana.client.rpc('update_settings', args);

  let settings = await ok(set({ p_quiet_hours: false }));
  assert.equal(settings.quiet_hours, false);
  assert.equal(settings.quiet_start, '22:30:00');

  settings = await ok(set({ p_muted_types: ['nudge', 'chat', 'nudge'] }));
  assert.deepEqual(settings.muted_types, ['chat', 'nudge']);
  assert.equal(settings.quiet_hours, false);

  settings = await ok(set({ p_quiet_start: '23:00', p_end_of_day_time: '21:15' }));
  assert.equal(settings.quiet_start, '23:00:00');
  assert.equal(settings.end_of_day_time, '21:15:00');
  assert.deepEqual(settings.muted_types, ['chat', 'nudge']);

  assert.match(await failure(set({ p_muted_types: ['spam'] })), /not a kind of notification/);
  settings = await ok(set({ p_muted_types: [] }));
  assert.deepEqual(settings.muted_types, []);
});

test('a nudge reaches the habit\'s owner as a notification', async () => {
  const sent = await ok(nudge(ben, run, '  Go go go  '));
  assert.equal(sent.sender_id, ben.id);
  assert.equal(sent.recipient_id, ana.id);
  assert.equal(sent.local_date, day());
  assert.equal(sent.message, 'Go go go');

  const [got] = await inbox(ana);
  assert.equal(got.type, 'nudge');
  assert.equal(got.title, 'Ben nudged you');
  assert.equal(got.body, '🏃 Run: Go go go');
  assert.equal(got.actor_id, ben.id);
  assert.equal(got.circle_id, circle.id);
  assert.equal(got.habit_id, run.id);
  assert.equal(got.nudge_id, sent.id);
  assert.equal(got.read_at, null);
  // Ana has no device registered, so it waits in the inbox only.
  assert.equal(got.push_state, 'skipped');
  assert.equal(got.push_note, 'no_device');

  assert.deepEqual(await inbox(ben), []);
  // Both ends can read the nudge; the rest of the circle cannot.
  assert.equal((await ok(ben.client.from('nudges').select('id'))).length, 1);
  assert.equal((await ok(ana.client.from('nudges').select('id'))).length, 1);
  assert.deepEqual(await ok(cy.client.from('nudges').select('id')), []);
});

test('one nudge per sender a day, and three per habit', async () => {
  assert.match(await failure(nudge(ben, run, 'Again')), /already nudged Ana/);

  const plain = await ok(nudge(cy, run, null));
  assert.equal(plain.message, 'You can do it!');
  await ok(nudge(dee, run, 'Shoes on'));
  assert.match(await failure(nudge(eve, run, 'Me too')), /had enough nudges/);
  assert.equal((await inbox(ana)).length, 3);
});

test('only habits shared with the sender and still open can be nudged', async () => {
  assert.match(await failure(nudge(ana, run, 'Hi')), /cannot nudge yourself/);

  const hidden = await ok(ana.client.rpc('create_habit', { ...base, p_title: 'Private' }));
  assert.match(await failure(nudge(ben, hidden, 'Hi')), /not shared with you/);

  const elsewhere = await ok(
    ana.client.rpc('create_habit', { ...base, p_title: 'Elsewhere', p_circle_ids: [solo.id] }),
  );
  assert.match(await failure(nudge(ben, elsewhere, 'Hi')), /not shared with you/);
  assert.match(await failure(nudge(ben, elsewhere, 'Hi', solo.id)), /not shared with you/);

  const done = await habitFor({ p_title: 'Done' });
  await ok(ana.client.rpc('check_in', { p_habit_id: done.id, p_date: day() }));
  assert.match(await failure(nudge(ben, done, 'Hi')), /does not need a nudge/);

  const today = new Date(`${day()}T00:00:00Z`).getUTCDay() || 7;
  const offDay = await habitFor({
    p_title: 'Off today',
    p_schedule_type: 'weekdays',
    p_weekdays: [(today % 7) + 1],
  });
  assert.match(await failure(nudge(ben, offDay, 'Hi')), /does not need a nudge/);

  const open = await habitFor({ p_title: 'Open' });
  assert.match(await failure(nudge(ben, open, 'x'.repeat(141))), /140 characters/);
  await failure(
    ben.client.from('nudges').insert({
      sender_id: ben.id, recipient_id: ana.id, habit_id: open.id, circle_id: circle.id,
      local_date: day(), message: 'Hi',
    }),
  );
});

test('a weekly habit is open until its week is met', async () => {
  const weekly = await habitFor({
    p_title: 'Swim', p_schedule_type: 'weekly', p_times_per_week: 1, p_circle_ids: [],
  });
  // 1 March 2027 is a Monday.
  sql(`
    update public.habits set start_date = '2027-03-01' where id = '${weekly.id}';
    insert into public.checkins (habit_id, user_id, local_date, value, completed)
    values ('${weekly.id}', '${ana.id}', '2027-03-02', 1, true);
  `);
  const [row] = sql(`
    select
      private.habit_due_on('${weekly.id}', '2027-03-01') as before_it,
      private.habit_due_on('${weekly.id}', '2027-03-02') as that_day,
      private.habit_due_on('${weekly.id}', '2027-03-05') as same_week,
      private.habit_due_on('${weekly.id}', '2027-03-08') as next_week,
      private.habit_due_on('${weekly.id}', '2027-02-27') as before_start
  `);
  assert.deepEqual(row, {
    before_it: false, // The week was met on the 2nd.
    that_day: false,
    same_week: false,
    next_week: true,
    before_start: false,
  });
});

test('the owner answers "On it" once, and the sender hears about it', async () => {
  const [mine] = await ok(ben.client.from('nudges').select('id, replied_at'));
  assert.equal(mine.replied_at, null);
  assert.match(
    await failure(cy.client.rpc('reply_to_nudge', { p_nudge_id: mine.id })),
    /not yours to answer/,
  );

  const answered = await ok(ana.client.rpc('reply_to_nudge', { p_nudge_id: mine.id }));
  assert.ok(answered.replied_at);
  const again = await ok(ana.client.rpc('reply_to_nudge', { p_nudge_id: mine.id }));
  assert.equal(again.replied_at, answered.replied_at);

  const got = await inbox(ben);
  assert.equal(got.length, 1);
  assert.equal(got[0].type, 'nudge_reply');
  assert.equal(got[0].title, 'Ana is on it');
  assert.equal(got[0].body, '🏃 Run');
  assert.equal(got[0].actor_id, ana.id);
});

test('a notification is pushed only when the rules allow it', async () => {
  const set = (args) => ok(ana.client.rpc('update_settings', args));
  /** Whether a notification for Ana would be pushed now: `push`, or why not. */
  const decide = (type, circleId = null) =>
    sql(`
      select coalesce(
        private.push_decision('${ana.id}', '${type}', ${circleId ? `'${circleId}'` : 'null'}),
        'push'
      ) as decision
    `)[0].decision;
  /** Writes a notification for Ana; null if nothing was written. */
  const write = (type) =>
    sql(`select private.notify('${ana.id}', '${type}', 'Title', 'Body') as id`)[0].id;

  await set({ p_quiet_hours: false, p_muted_types: [] });
  assert.equal(decide('nudge'), 'no_device');

  await ok(ana.client.rpc('register_push_token', { p_platform: 'android', p_token: 'test-device-ana' }));
  assert.equal(decide('nudge', circle.id), 'push');

  // A type switched off still reaches the inbox, unless it is an alert about
  // the person's own habits.
  await set({ p_muted_types: ['nudge', 'reminder'] });
  assert.equal(decide('nudge'), 'type_off');
  assert.equal(write('reminder'), null);
  const kept = write('nudge');
  const [row] = sql(`select push_state, push_note from public.notifications where id = '${kept}'`);
  assert.deepEqual(row, { push_state: 'skipped', push_note: 'type_off' });
  await set({ p_muted_types: [] });

  await ok(ana.client.rpc('set_circle_muted', { p_circle_id: circle.id, p_muted: true }));
  assert.equal(decide('nudge', circle.id), 'circle_muted');
  assert.equal(decide('nudge', solo.id), 'push');
  await ok(ana.client.rpc('set_circle_muted', { p_circle_id: circle.id, p_muted: false }));
  assert.equal(decide('nudge', circle.id), 'push');

  // Quiet all day, near enough: only reminders the person set get through.
  await set({ p_quiet_hours: true, p_quiet_start: '00:00', p_quiet_end: '23:59:59' });
  assert.equal(decide('nudge'), 'quiet_hours');
  assert.equal(decide('reminder'), 'push');
  // The same window written the other way round is the single second before midnight.
  await set({ p_quiet_start: '23:59:59', p_quiet_end: '00:00' });
  assert.equal(decide('nudge'), 'push');
  await set({ p_quiet_hours: false });

  // Five pushes a day about other people's activity; nudges are not counted.
  const pushed = ['reaction', 'comment', 'reaction', 'member_joined']
    .map((type) => `('${ana.id}', '${type}', 'Title', 'Body', 'sent')`)
    .join(', ');
  sql(`insert into public.notifications (user_id, type, title, body, push_state) values ${pushed}`);
  assert.equal(decide('friend_milestone'), 'push');
  sql(`
    insert into public.notifications (user_id, type, title, body, push_state)
    values ('${ana.id}', 'friend_milestone', 'Title', 'Body', 'sent')
  `);
  assert.equal(decide('reaction'), 'daily_cap');
  assert.equal(decide('nudge'), 'push');

  await ok(ana.client.rpc('unregister_push_token', { p_token: 'test-device-ana' }));
  assert.equal(decide('nudge'), 'no_device');
});

test('people mute only circles they are in, and leaving forgets the mute', async () => {
  assert.match(
    await failure(ben.client.rpc('set_circle_muted', { p_circle_id: solo.id, p_muted: true })),
    /not in that circle/,
  );
  await ok(eve.client.rpc('set_circle_muted', { p_circle_id: circle.id, p_muted: true }));
  assert.equal((await ok(eve.client.from('circle_mutes').select('circle_id'))).length, 1);
  assert.deepEqual(await ok(ben.client.from('circle_mutes').select('circle_id')), []);

  await ok(eve.client.rpc('leave_circle', { p_circle_id: circle.id }));
  const [left] = sql(`select count(*) as n from public.circle_mutes where user_id = '${eve.id}'`);
  assert.equal(Number(left.n), 0);
});

test('people mark their own notifications read', async () => {
  const before = await inbox(ana);
  assert.ok(before.length >= 3);
  assert.ok(before.every((n) => n.read_at === null));

  await ok(ben.client.rpc('mark_notifications_read', { p_ids: [before[0].id] }));
  assert.ok((await inbox(ana)).every((n) => n.read_at === null));

  await ok(ana.client.rpc('mark_notifications_read', { p_ids: [before[0].id] }));
  let now = await inbox(ana);
  assert.ok(now[0].read_at);
  assert.ok(now.slice(1).every((n) => n.read_at === null));

  await ok(ana.client.rpc('mark_notifications_read'));
  now = await inbox(ana);
  assert.ok(now.every((n) => n.read_at));

  await failure(ana.client.from('notifications').delete().eq('user_id', ana.id));
  await failure(ana.client.from('notifications').update({ title: 'Edited' }).eq('user_id', ana.id));
});

// A browser's public key and secret, as a subscription gives them.
const BROWSER_KEYS = {
  p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
};

test('a browser registers with a push address and its keys, and nothing else is kept', async () => {
  const register = (token, keys, platform = 'web') =>
    cy.client.rpc('register_push_token', { p_platform: platform, p_token: token, p_web_keys: keys });
  const stored = () =>
    sql(`select platform, token, web_keys from public.push_tokens where user_id = '${cy.id}' order by token`);

  await ok(register('https://push.example/cy', { ...BROWSER_KEYS, extra: 'dropped' }));
  // A phone has no keys; any that are sent are ignored.
  await ok(register('test-device-cy', BROWSER_KEYS, 'android'));
  assert.deepEqual(stored(), [
    { platform: 'web', token: 'https://push.example/cy', web_keys: BROWSER_KEYS },
    { platform: 'android', token: 'test-device-cy', web_keys: null },
  ]);

  // Not an https address, or keys that are missing or malformed.
  await failure(register('http://push.example/cy', BROWSER_KEYS));
  await failure(register('push.example/cy', BROWSER_KEYS));
  await failure(register('https://push.example/cy 2', BROWSER_KEYS));
  await failure(register('https://push.example/cy2', null));
  await failure(register('https://push.example/cy2', { p256dh: BROWSER_KEYS.p256dh }));
  await failure(register('https://push.example/cy2', { ...BROWSER_KEYS, auth: 'short' }));
  await failure(register('https://push.example/cy2', { ...BROWSER_KEYS, p256dh: 'not a key' }));
  await failure(register('https://push.example/cy2', { ...BROWSER_KEYS, auth: 42 }));
  assert.equal(stored().length, 2);

  await ok(cy.client.rpc('unregister_push_token', { p_token: 'https://push.example/cy' }));
  await ok(cy.client.rpc('unregister_push_token', { p_token: 'test-device-cy' }));
  assert.equal(stored().length, 0);
});

test('only the dispatcher can claim pushes and report on them', async () => {
  await failure(ben.client.rpc('claim_pushes'));
  await failure(ben.client.rpc('finish_pushes', { p_results: [] }));
  await failure(ben.client.from('push_tokens').select('token'));

  await ok(ben.client.rpc('register_push_token', { p_platform: 'android', p_token: 'test-device-ben' }));
  await ok(
    ben.client.rpc('register_push_token', {
      p_platform: 'web',
      p_token: 'https://push.example/ben',
      p_web_keys: BROWSER_KEYS,
    }),
  );
  // The same device again, now signed in as Cy: it moves to Cy.
  await ok(cy.client.rpc('register_push_token', { p_platform: 'android', p_token: 'test-device-ben' }));
  await ok(ben.client.rpc('update_settings', { p_quiet_hours: false }));

  const state = (id) =>
    sql(`select push_state, push_note from public.notifications where id = '${id}'`)[0];
  /** Puts back what a claim took that is not this test's, for the real dispatcher. */
  const release = (rows) => {
    // When a claim comes back empty, the query tool answers with the rows of
    // the statement before it; those are not claims.
    const ids = rows
      .filter((row) => row.notification_id)
      .map((row) => `'${row.notification_id}'`)
      .join(', ');
    if (!ids) return;
    sql(`update public.notifications set push_state = 'pending', pushed_at = null where id in (${ids})`);
  };

  // Queued and claimed in one transaction, before the real dispatcher can see them.
  const claimed = sql(`
    select private.notify('${ben.id}', 'nudge', 'First test push', 'Body');
    select private.notify('${ben.id}', 'nudge', 'Second test push', 'Body');
    select * from public.claim_pushes(200);
  `);
  const first = claimed.find((row) => row.title === 'First test push');
  const second = claimed.find((row) => row.title === 'Second test push');
  release(claimed.filter((row) => row !== first && row !== second));
  assert.ok(first && second);
  assert.deepEqual(
    first.tokens.map((t) => `${t.platform}:${t.token}`),
    ['web:https://push.example/ben'],
  );
  assert.equal(state(first.notification_id).push_state, 'sending');
  // Claimed once only.
  const again = sql('select * from public.claim_pushes(200)');
  release(again);
  assert.equal(again.some((row) => row.notification_id === first.notification_id), false);

  const results = JSON.stringify([
    { notification_id: first.notification_id, state: 'sent', note: null },
    { notification_id: second.notification_id, state: 'failed', note: 'device_gone' },
  ]);
  sql(`
    select public.finish_pushes(
      '${results}'::jsonb,
      array(select id from public.push_tokens where token = 'https://push.example/ben')
    )
  `);
  assert.deepEqual(state(first.notification_id), { push_state: 'sent', push_note: null });
  assert.deepEqual(state(second.notification_id), { push_state: 'failed', push_note: 'device_gone' });
  const [left] = sql(`select count(*) as n from public.push_tokens where user_id = '${ben.id}'`);
  assert.equal(Number(left.n), 0);

  // A push that waited too long is dropped rather than sent late.
  await ok(ben.client.rpc('register_push_token', { p_platform: 'android', p_token: 'test-device-ben-2' }));
  const later = sql(`
    select private.notify('${ben.id}', 'nudge', 'Stale test push', 'Body');
    update public.notifications set created_at = now() - interval '11 minutes'
    where user_id = '${ben.id}' and title = 'Stale test push';
    select * from public.claim_pushes(200);
  `);
  release(later);
  assert.equal(later.some((row) => row.title === 'Stale test push'), false);
  const [stale] = sql(`
    select push_state, push_note from public.notifications
    where user_id = '${ben.id}' and title = 'Stale test push'
  `);
  assert.deepEqual(stale, { push_state: 'skipped', push_note: 'expired' });
});
