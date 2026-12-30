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

let ana, ben, cy, dee, circle, second, habit, event;

/** The events of a circle as `user` sees them, oldest first. */
const feed = async (user, circleId = circle.id) =>
  ok(
    user.client
      .from('feed_events')
      .select('id, kind, actor_id, habit_id, checkin_id, data, reactions (emoji, user_id), comments (id, body, user_id)')
      .eq('circle_id', circleId)
      .order('created_at'),
  );

const kinds = (events) => events.map((e) => e.kind);

before(async () => {
  [ana, ben, cy, dee] = await Promise.all([
    makeUser('Ana'),
    makeUser('Ben'),
    makeUser('Cy'),
    makeUser('Dee'),
  ]);
  circle = await ok(ana.client.rpc('create_circle', { p_name: 'Feeders' }));
  second = await ok(ana.client.rpc('create_circle', { p_name: 'Second' }));
  await ok(ben.client.rpc('join_circle', { p_code: circle.invite_code }));
  await ok(cy.client.rpc('join_circle', { p_code: circle.invite_code }));
});

after(cleanUp);

test('joining a circle is posted to it; creating one is not', async () => {
  const events = await feed(ana);
  assert.deepEqual(kinds(events), ['member_joined', 'member_joined']);
  assert.deepEqual(events.map((e) => e.actor_id), [ben.id, cy.id]);
  assert.deepEqual(await feed(ana, second.id), []);
});

test('completing a habit is posted to each circle it is shared with', async () => {
  habit = await ok(
    ana.client.rpc('create_habit', { ...base, p_circle_ids: [circle.id, second.id] }),
  );
  const checkin = await ok(ana.client.rpc('check_in', { p_habit_id: habit.id, p_date: day() }));

  for (const circleId of [circle.id, second.id]) {
    const posted = (await feed(ana, circleId)).filter((e) => e.kind === 'checkin');
    assert.equal(posted.length, 1);
    assert.equal(posted[0].actor_id, ana.id);
    assert.equal(posted[0].habit_id, habit.id);
    assert.equal(posted[0].checkin_id, checkin.id);
  }
  event = (await feed(ben)).find((e) => e.kind === 'checkin');
  assert.ok(event, 'a circle mate sees the event');

  // Checking in again for the same day changes the check-in, not the feed.
  await ok(ana.client.rpc('check_in', { p_habit_id: habit.id, p_date: day(), p_note: 'Ch. 2' }));
  assert.equal((await feed(ben)).filter((e) => e.kind === 'checkin').length, 1);
});

test('a private habit posts nothing, and outsiders see no feed', async () => {
  const quiet = await ok(ana.client.rpc('create_habit', { ...base, p_title: 'Private' }));
  await ok(ana.client.rpc('check_in', { p_habit_id: quiet.id, p_date: day() }));
  assert.equal((await feed(ben)).filter((e) => e.habit_id === quiet.id).length, 0);
  assert.deepEqual(await feed(dee), []);
  assert.deepEqual(await ok(dee.client.from('reactions').select('emoji')), []);
  assert.deepEqual(await ok(dee.client.from('comments').select('id')), []);
});

test('an amount is posted when it reaches the target and withdrawn if it drops back', async () => {
  const water = await ok(
    ana.client.rpc('create_habit', {
      ...base, p_title: 'Water', p_kind: 'count', p_target: 8, p_circle_ids: [circle.id],
    }),
  );
  const posted = async () => (await feed(ben)).filter((e) => e.habit_id === water.id).length;
  const amount = (value) =>
    ok(ana.client.rpc('check_in', { p_habit_id: water.id, p_date: day(), p_value: value }));

  await amount(3);
  assert.equal(await posted(), 0);
  await amount(8);
  assert.equal(await posted(), 1);
  await amount(9);
  assert.equal(await posted(), 1);
  await amount(5);
  assert.equal(await posted(), 0);
});

test('members react with a fixed set of emoji, and toggle them off again', async () => {
  const react = (user, emoji) =>
    user.client.rpc('toggle_reaction', { p_event_id: event.id, p_emoji: emoji });

  assert.equal(await ok(react(ben, '🔥')), true);
  assert.equal(await ok(react(ben, '👏')), true);
  assert.equal(await ok(react(cy, '🔥')), true);
  let reactions = (await feed(ana)).find((e) => e.id === event.id).reactions;
  assert.equal(reactions.length, 3);
  assert.equal(reactions.filter((r) => r.emoji === '🔥').length, 2);

  assert.equal(await ok(react(ben, '🔥')), false);
  reactions = (await feed(ana)).find((e) => e.id === event.id).reactions;
  assert.deepEqual(
    reactions.map((r) => `${r.emoji}${r.user_id === ben.id ? 'ben' : 'cy'}`).sort(),
    ['👏ben', '🔥cy'],
  );

  assert.match(await failure(react(ben, '💩')), /not available/);
  assert.match(await failure(react(dee, '🔥')), /no longer available/);
  await failure(ben.client.from('reactions').insert({ event_id: event.id, user_id: ben.id, emoji: '🎉' }));
});

test('members comment; the author or the circle owner can remove a comment', async () => {
  const say = (user, body) => user.client.rpc('add_comment', { p_event_id: event.id, p_body: body });

  const first = await ok(say(ben, '  Nice one!  '));
  assert.equal(first.body, 'Nice one!');
  assert.equal(first.user_id, ben.id);
  const second = await ok(say(cy, 'Keep going'));

  assert.match(await failure(say(ben, '   ')), /Write something/);
  assert.match(await failure(say(ben, 'x'.repeat(501))), /500 characters/);
  assert.match(await failure(say(dee, 'Hi')), /no longer available/);
  await failure(ben.client.from('comments').insert({ event_id: event.id, user_id: ben.id, body: 'Hi' }));
  await failure(ben.client.from('comments').update({ body: 'Edited' }).eq('id', first.id));

  const remove = (user, id) => user.client.rpc('delete_comment', { p_comment_id: id });
  assert.match(await failure(remove(cy, first.id)), /not yours/);
  await ok(remove(ben, first.id)); // author
  await ok(remove(ana, second.id)); // circle owner
  assert.deepEqual((await feed(ben)).find((e) => e.id === event.id).comments, []);
});

test('unsharing a habit hides its events from that circle; sharing again brings them back', async () => {
  await ok(ben.client.rpc('add_comment', { p_event_id: event.id, p_body: 'Still here?' }));
  const seen = async () => (await feed(ben)).filter((e) => e.habit_id === habit.id).length;
  assert.equal(await seen(), 1);

  await ok(ana.client.rpc('update_habit', { p_habit_id: habit.id, ...base, p_circle_ids: [second.id] }));
  assert.equal(await seen(), 0);
  assert.deepEqual(await ok(ben.client.from('comments').select('id').eq('event_id', event.id)), []);
  assert.match(
    await failure(ben.client.rpc('add_comment', { p_event_id: event.id, p_body: 'Hello?' })),
    /no longer available/,
  );

  await ok(ana.client.rpc('update_habit', { p_habit_id: habit.id, ...base, p_circle_ids: [circle.id, second.id] }));
  assert.equal(await seen(), 1);
});

test('undoing a check-in removes its event with its reactions and comments', async () => {
  await ok(ana.client.rpc('undo_check_in', { p_habit_id: habit.id, p_date: day() }));
  assert.equal((await feed(ben)).filter((e) => e.habit_id === habit.id).length, 0);
  const left = sql(`select count(*) as n from public.comments where event_id = '${event.id}'`);
  assert.equal(Number(left[0].n), 0);
});

test('reaching a seven-day streak is posted once, after the check-in that earned it', async () => {
  const run = await ok(
    ana.client.rpc('create_habit', { ...base, p_title: 'Run', p_circle_ids: [circle.id] }),
  );
  const rows = [-6, -5, -4, -3, -2, -1]
    .map((offset) => `('${run.id}', '${ana.id}', '${day(offset)}', 1, true)`)
    .join(', ');
  sql(`
    update public.habits set start_date = '${day(-6)}' where id = '${run.id}';
    insert into public.checkins (habit_id, user_id, local_date, value, completed) values ${rows};
  `);
  const about = async () => (await feed(ben)).filter((e) => e.habit_id === run.id);
  assert.equal((await about()).filter((e) => e.kind === 'streak_milestone').length, 0);

  await ok(ana.client.rpc('check_in', { p_habit_id: run.id, p_date: day() }));
  const events = await about();
  assert.deepEqual(kinds(events).slice(-2), ['checkin', 'streak_milestone']);
  assert.deepEqual(events.at(-1).data, { streak: 7 });

  // Undoing and redoing does not leave two milestones behind.
  await ok(ana.client.rpc('undo_check_in', { p_habit_id: run.id, p_date: day() }));
  assert.equal((await about()).filter((e) => e.kind === 'streak_milestone').length, 0);
  await ok(ana.client.rpc('check_in', { p_habit_id: run.id, p_date: day() }));
  assert.equal((await about()).filter((e) => e.kind === 'streak_milestone').length, 1);
});

test('the last chance to carry a run on follows the schedule', () => {
  // 1 March 2027 is a Monday.
  const [row] = sql(`
    select
      private.streak_last_chance('daily', null, '2027-03-04') as daily,
      private.streak_last_chance('weekdays', '{1,3,5}', '2027-03-01') as midweek,
      private.streak_last_chance('weekdays', '{1,3,5}', '2027-03-05') as over_weekend,
      private.streak_last_chance('weekdays', '{7}', '2027-03-07') as once_a_week,
      private.streak_last_chance('weekly', null, '2027-03-15') as weekly
  `);
  assert.deepEqual(row, {
    daily: '2027-03-05',
    midweek: '2027-03-03',
    over_weekend: '2027-03-08',
    once_a_week: '2027-03-14',
    weekly: '2027-03-28',
  });
});

test('a streak that can no longer be saved is posted once', async () => {
  /** A habit shared with the circle, done every day from `from` to `to` days from today. */
  const withRun = async (title, from, to) => {
    const made = await ok(
      ana.client.rpc('create_habit', { ...base, p_title: title, p_circle_ids: [circle.id] }),
    );
    const rows = [];
    for (let offset = from; offset <= to; offset++) {
      rows.push(`('${made.id}', '${ana.id}', '${day(offset)}', 1, true)`);
    }
    sql(`
      update public.habits set start_date = '${day(from)}' where id = '${made.id}';
      insert into public.checkins (habit_id, user_id, local_date, value, completed) values ${rows.join(', ')};
    `);
    return made;
  };
  const over = await withRun('Stretch', -6, -3); // four days; the missed day is two days back
  const saveable = await withRun('Walk', -6, -2); // missed only yesterday, which can still be added
  const short = await withRun('Floss', -4, -3); // two days is not news
  const stale = await withRun('Journal', -12, -9); // ended a week ago

  const endings = async (made) =>
    (await feed(cy)).filter((e) => e.kind === 'streak_ended' && e.habit_id === made.id);
  const tick = () => sql('select private.post_ended_streaks()');

  tick();
  const posted = await endings(over);
  assert.equal(posted.length, 1);
  assert.equal(posted[0].actor_id, ana.id);
  assert.deepEqual(posted[0].data, { streak: 4 });
  for (const quiet of [saveable, short, stale]) {
    assert.deepEqual(await endings(quiet), []);
  }

  // Adding yesterday late carries the run on, and nothing is posted twice.
  await ok(ana.client.rpc('check_in', { p_habit_id: saveable.id, p_date: day(-1) }));
  tick();
  assert.equal((await endings(over)).length, 1);
  for (const quiet of [saveable, short, stale]) {
    assert.deepEqual(await endings(quiet), []);
  }
});

test('clients cannot write events', async () => {
  await failure(
    ben.client.from('feed_events').insert({ circle_id: circle.id, actor_id: ben.id, kind: 'member_joined' }),
  );
  await failure(ben.client.from('feed_events').delete().eq('circle_id', circle.id));
});

test('leaving a circle takes the leaver\'s events, reactions and comments with them', async () => {
  const joined = (await feed(ana)).find((e) => e.kind === 'member_joined' && e.actor_id === cy.id);
  await ok(ben.client.rpc('toggle_reaction', { p_event_id: joined.id, p_emoji: '🎉' }));
  await ok(ben.client.rpc('add_comment', { p_event_id: joined.id, p_body: 'Welcome!' }));

  const benJoined = (await feed(ana)).find((e) => e.kind === 'member_joined' && e.actor_id === ben.id);
  await ok(ben.client.rpc('leave_circle', { p_circle_id: circle.id }));

  const events = await feed(ana);
  assert.equal(events.some((e) => e.id === benJoined.id), false);
  const stillThere = events.find((e) => e.id === joined.id);
  assert.deepEqual(stillThere.reactions, []);
  assert.deepEqual(stillThere.comments, []);
});
