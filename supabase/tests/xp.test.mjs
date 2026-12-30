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

const base = {
  p_title: 'Read',
  p_emoji: '📚',
  p_color: 'leaf',
  p_kind: 'check',
  p_target: null,
  p_unit: null,
  p_schedule_type: 'daily',
  p_weekdays: null,
  p_times_per_week: null,
  p_reminder_times: [],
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
  p_milestones: [{ title: 'Design' }, { title: 'Ship' }],
  p_deadline: null,
  p_circle_ids: [],
};

let ana, ben, circle;

before(async () => {
  [ana, ben] = await Promise.all([makeUser('Ana'), makeUser('Ben')]);
  circle = await ok(ana.client.rpc('create_circle', { p_name: 'Growers' }));
  await ok(ben.client.rpc('join_circle', { p_code: circle.invite_code }));
});

after(cleanUp);

const habit = (user, changes = {}) => ok(user.client.rpc('create_habit', { ...base, ...changes }));
const checkIn = (user, h, date = day(), extra = {}) =>
  ok(user.client.rpc('check_in', { p_habit_id: h.id, p_date: date, ...extra }));
const undo = (user, h, date = day()) =>
  ok(user.client.rpc('undo_check_in', { p_habit_id: h.id, p_date: date }));
const archive = (user, h, archived = true) =>
  ok(user.client.rpc('set_habit_archived', { p_habit_id: h.id, p_archived: archived }));
/** The person's total as their profile has it. */
const total = async (user) =>
  (await ok(user.client.from('profiles').select('xp').eq('id', user.id)))[0].xp;
/** The person's ledger as `kind amount`, oldest first. */
const ledger = async (user) =>
  (
    await ok(
      user.client.from('xp_events').select('kind, amount, label').order('created_at').order('kind'),
    )
  ).map((row) => `${row.kind} ${row.amount}`);
/** Clears a person's habits, goals and XP between tests. */
const reset = (...users) =>
  sql(
    users
      .map(
        (user) => `
          delete from public.habits where owner_id = '${user.id}';
          delete from public.goals where owner_id = '${user.id}';
          delete from public.xp_events where user_id = '${user.id}';
          update public.profiles set xp = 0 where id = '${user.id}';`,
      )
      .join('\n'),
  );

test('a check-in earns XP once; undoing it takes the XP back', async () => {
  reset(ana);
  const read = await habit(ana);
  const run = await habit(ana, { p_title: 'Run' });

  await checkIn(ana, read);
  assert.deepEqual(await ledger(ana), ['checkin 10']);
  assert.equal(await total(ana), 10);

  await undo(ana, read);
  assert.deepEqual(await ledger(ana), []);
  assert.equal(await total(ana), 0);

  await checkIn(ana, read);
  await checkIn(ana, read, day(), { p_note: 'Again, with a note' });
  assert.equal(await total(ana), 10, 'checking in again the same day earns nothing more');

  const rows = await ok(ana.client.from('xp_events').select('label, local_date'));
  assert.deepEqual(rows, [{ label: '📚 Read', local_date: day() }]);
  assert.deepEqual(await ledger(ben), [], 'a ledger is private');
  void run;
});

test('finishing every habit scheduled that day earns a bonus', async () => {
  reset(ana);
  const read = await habit(ana);
  const run = await habit(ana, { p_title: 'Run' });
  // Counted per week: has no set days, so it neither earns nor blocks the bonus.
  await habit(ana, { p_title: 'Swim', p_schedule_type: 'weekly', p_times_per_week: 2 });
  // Scheduled on no day that is today.
  const off = ((new Date(`${day()}T00:00:00Z`).getUTCDay() + 6) % 7) + 1; // ISO weekday of today
  await habit(ana, { p_title: 'Rest', p_schedule_type: 'weekdays', p_weekdays: [(off % 7) + 1] });

  await checkIn(ana, read);
  assert.equal(await total(ana), 10);
  await checkIn(ana, run);
  assert.deepEqual((await ledger(ana)).sort(), ['checkin 10', 'checkin 10', 'day_complete 15']);
  assert.equal(await total(ana), 35);

  await undo(ana, run);
  assert.equal(await total(ana), 10, 'the bonus goes when the day is no longer full');
  await checkIn(ana, run);
  assert.equal(await total(ana), 35);

  const more = await habit(ana, { p_title: 'Stretch' });
  assert.equal(await total(ana), 20, 'a habit added today has to be done too');
  await archive(ana, more);
  assert.equal(await total(ana), 35, 'archiving it gives the day back');
});

test('a partly done count habit earns nothing until its target is met', async () => {
  reset(ana);
  const water = await habit(ana, {
    p_title: 'Water',
    p_kind: 'count',
    p_target: 8,
    p_unit: 'glasses',
  });
  await checkIn(ana, water, day(), { p_value: 3 });
  assert.equal(await total(ana), 0);
  await checkIn(ana, water, day(), { p_value: 8 });
  assert.equal(await total(ana), 25, 'the check-in and the full day');
  await checkIn(ana, water, day(), { p_value: 5 });
  assert.equal(await total(ana), 0, 'falling back under the target takes both away');
});

test('streak milestones earn XP once, even if the streak is lost and rebuilt', async () => {
  reset(ana);
  const read = await habit(ana);
  const dates = Array.from({ length: 6 }, (_, i) => `('${read.id}', '${ana.id}', '${day(-6 + i)}', 1, true)`);
  sql(`
    update public.habits set start_date = '${day(-10)}' where id = '${read.id}';
    insert into public.checkins (habit_id, user_id, local_date, value, completed)
    values ${dates.join(', ')};
  `);
  // Six days of history: 60 XP, plus yesterday's full day.
  assert.equal(await total(ana), 75);

  await checkIn(ana, read);
  const rows = await ok(
    ana.client.from('xp_events').select('amount, label').eq('kind', 'streak_milestone'),
  );
  assert.deepEqual(rows, [{ amount: 50, label: '📚 Read · 7-day streak' }]);
  assert.equal(await total(ana), 75 + 10 + 15 + 50);

  await undo(ana, read);
  assert.equal(await total(ana), 75 + 50, 'the milestone stays');
  await checkIn(ana, read);
  assert.equal(await total(ana), 75 + 10 + 15 + 50, 'and is not earned twice');
});

test('goal milestones and achieving a goal earn XP that follows the goal', async () => {
  reset(ana);
  const goal = await ok(ana.client.rpc('create_goal', checklist));
  const milestones = await ok(
    ana.client.from('goal_milestones').select('id, title').eq('goal_id', goal.id).order('position'),
  );
  const tick = (milestone, done) =>
    ok(ana.client.rpc('set_milestone_done', { p_milestone_id: milestone.id, p_done: done }));

  await tick(milestones[0], true);
  assert.deepEqual(await ledger(ana), ['goal_milestone 30']);
  await tick(milestones[1], true);
  assert.deepEqual((await ledger(ana)).sort(), [
    'goal_achieved 200',
    'goal_milestone 30',
    'goal_milestone 30',
  ]);
  assert.equal(await total(ana), 260);

  await tick(milestones[1], false);
  assert.equal(await total(ana), 30, 'unticking takes back the milestone and the achievement');
  await tick(milestones[1], true);
  assert.equal(await total(ana), 260);

  await ok(ana.client.rpc('delete_goal', { p_goal_id: goal.id }));
  assert.equal(await total(ana), 0, 'a deleted goal takes its XP with it');
});

test('cheering a friend on earns a little, once per post and ten times a day', async () => {
  reset(ana, ben);
  const read = await habit(ana, { p_circle_ids: [circle.id] });
  await checkIn(ana, read);
  const [event] = await ok(
    ben.client.from('feed_events').select('id').eq('habit_id', read.id).eq('kind', 'checkin'),
  );

  await ok(ben.client.rpc('toggle_reaction', { p_event_id: event.id, p_emoji: '🔥' }));
  await ok(ben.client.rpc('add_comment', { p_event_id: event.id, p_body: 'Nice one' }));
  await ok(ben.client.rpc('toggle_reaction', { p_event_id: event.id, p_emoji: '👏' }));
  assert.deepEqual(await ledger(ben), ['cheer 2']);

  await ok(ana.client.rpc('toggle_reaction', { p_event_id: event.id, p_emoji: '🎉' }));
  assert.equal(await total(ana), 25, 'reacting to her own post earns nothing');

  // Nine more posts to cheer today reach the limit; an eleventh earns nothing.
  const dates = Array.from({ length: 10 }, (_, i) => `('${read.id}', '${ana.id}', '${day(-30 - i)}', 1, true)`);
  sql(`
    update public.habits set start_date = '${day(-60)}' where id = '${read.id}';
    insert into public.checkins (habit_id, user_id, local_date, value, completed)
    values ${dates.join(', ')};
  `);
  const events = await ok(
    ben.client
      .from('feed_events')
      .select('id')
      .eq('habit_id', read.id)
      .eq('kind', 'checkin')
      .neq('id', event.id),
  );
  assert.equal(events.length, 10);
  for (const other of events) {
    await ok(ben.client.rpc('toggle_reaction', { p_event_id: other.id, p_emoji: '💪' }));
  }
  assert.equal(await total(ben), 20);
});

test('a nudge answered within three hours earns the nudger XP', async () => {
  reset(ana, ben);
  const read = await habit(ana, { p_circle_ids: [circle.id] });
  const run = await habit(ana, { p_title: 'Run', p_circle_ids: [circle.id] });
  const nudge = (h) =>
    ok(ben.client.rpc('send_nudge', { p_habit_id: h.id, p_circle_id: circle.id }));

  await nudge(read);
  await checkIn(ana, read);
  const rows = await ok(ben.client.from('xp_events').select('kind, amount, label'));
  assert.deepEqual(rows, [{ kind: 'nudge_assist', amount: 5, label: '📚 Read' }]);

  await nudge(run);
  sql(
    `update public.nudges set created_at = now() - interval '4 hours'
     where habit_id = '${run.id}'`,
  );
  await checkIn(ana, run);
  assert.equal(await total(ben), 5, 'a nudge from long before did not do it');
});

test('reaching a level is posted to the circle, once', async () => {
  reset(ana, ben);
  const read = await habit(ana);
  const levelUps = () =>
    ok(
      ben.client
        .from('feed_events')
        .select('actor_id, data')
        .eq('circle_id', circle.id)
        .eq('kind', 'level_up'),
    );
  sql(`delete from public.feed_events where circle_id = '${circle.id}' and kind = 'level_up'`);

  // 90 XP on the ledger, then a check-in and a full day make 115: level 2.
  sql(
    `insert into public.xp_events (user_id, kind, amount, source, local_date)
     values ('${ana.id}', 'cheer', 90, 'test:head-start', '${day(-3)}')`,
  );
  assert.equal(await total(ana), 90);
  assert.deepEqual(await levelUps(), []);

  await checkIn(ana, read);
  assert.equal(await total(ana), 115);
  assert.deepEqual(await levelUps(), [{ actor_id: ana.id, data: { level: 2 } }]);

  await undo(ana, read);
  await checkIn(ana, read);
  assert.equal((await levelUps()).length, 1, 'dipping under the level and back is not news again');

  const levels = sql(
    `select array_agg(private.level_for_xp(x) order by x) as levels
     from unnest(array[0, 99, 100, 399, 400, 1199, 1200, 2999, 3000, 6999, 7000, 50000]) as x`,
  )[0].levels;
  assert.deepEqual(levels, [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
});
