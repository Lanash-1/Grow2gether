import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { cleanUp, failure, makeUser, ok, sql } from './helpers.mjs';

const base = {
  p_title: 'Habit',
  p_emoji: '✅',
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

let ana, ben, cy, circle;

before(async () => {
  [ana, ben, cy] = await Promise.all([makeUser('Ana'), makeUser('Ben'), makeUser('Cy')]);
  circle = await ok(ana.client.rpc('create_circle', { p_name: 'Streakers' }));
  await ok(ben.client.rpc('join_circle', { p_code: circle.invite_code }));
});

after(cleanUp);

const stats = async (user, habit) =>
  (
    await ok(
      user.client
        .from('habit_stats')
        .select('current_streak, streak_end, best_streak, total_completions, last_completed_date')
        .eq('habit_id', habit.id),
    )
  )[0];

/**
 * Makes a habit that began on 1 March 2026 (a Sunday; 2 March is a Monday)
 * and records it as completed on the given dates.
 */
async function habitWithHistory(changes, dates, { partial = [] } = {}) {
  const habit = await ok(ana.client.rpc('create_habit', { ...base, ...changes }));
  const rows = [
    ...dates.map((date) => `('${habit.id}', '${ana.id}', '${date}', 1, true)`),
    ...partial.map((date) => `('${habit.id}', '${ana.id}', '${date}', 1, false)`),
  ];
  sql(`
    update public.habits set start_date = '2026-03-01' where id = '${habit.id}';
    insert into public.checkins (habit_id, user_id, local_date, value, completed)
    values ${rows.join(', ')};
  `);
  return habit;
}

test('a new habit starts with a row of zeros', async () => {
  const habit = await ok(ana.client.rpc('create_habit', base));
  assert.deepEqual(await stats(ana, habit), {
    current_streak: 0,
    streak_end: null,
    best_streak: 0,
    total_completions: 0,
    last_completed_date: null,
  });
});

test('a daily streak counts consecutive days and remembers the best run', async () => {
  const habit = await habitWithHistory({}, [
    '2026-03-01', '2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05',
    // 6 March missed.
    '2026-03-07', '2026-03-08',
  ]);
  assert.deepEqual(await stats(ana, habit), {
    current_streak: 2,
    streak_end: '2026-03-08',
    best_streak: 5,
    total_completions: 7,
    last_completed_date: '2026-03-08',
  });
});

test('an amount short of the target does not extend a streak', async () => {
  const habit = await habitWithHistory({}, ['2026-03-01', '2026-03-02', '2026-03-04'], {
    partial: ['2026-03-03'],
  });
  const result = await stats(ana, habit);
  assert.equal(result.current_streak, 1);
  assert.equal(result.best_streak, 2);
  assert.equal(result.total_completions, 3);
});

test('days off never break a weekday streak', async () => {
  // Monday, Wednesday, Friday, Monday.
  const habit = await habitWithHistory(
    { p_schedule_type: 'weekdays', p_weekdays: [1, 3, 5] },
    ['2026-03-02', '2026-03-04', '2026-03-06', '2026-03-09'],
  );
  let result = await stats(ana, habit);
  assert.equal(result.current_streak, 4);
  assert.equal(result.streak_end, '2026-03-09');

  // Taking Wednesday away splits the run.
  sql(`delete from public.checkins where habit_id = '${habit.id}' and local_date = '2026-03-04'`);
  result = await stats(ana, habit);
  assert.equal(result.current_streak, 2);
  assert.equal(result.best_streak, 2);
  assert.equal(result.total_completions, 3);
});

test('an N-per-week streak counts weeks that met the target', async () => {
  const habit = await habitWithHistory({ p_schedule_type: 'weekly', p_times_per_week: 2 }, [
    '2026-03-02', '2026-03-05', // week of 2 March: met
    '2026-03-10', '2026-03-15', // week of 9 March: met (Tuesday and Sunday)
    '2026-03-18', // week of 16 March: one short
    '2026-03-23', '2026-03-24', '2026-03-27', // week of 23 March: met, with one to spare
  ]);
  assert.deepEqual(await stats(ana, habit), {
    current_streak: 1,
    streak_end: '2026-03-23',
    best_streak: 2,
    total_completions: 8,
    last_completed_date: '2026-03-27',
  });
});

test('changing the schedule recounts the streak', async () => {
  const habit = await habitWithHistory({}, ['2026-03-02', '2026-03-04', '2026-03-06']);
  assert.equal((await stats(ana, habit)).current_streak, 1);

  await ok(
    ana.client.rpc('update_habit', {
      p_habit_id: habit.id,
      ...base,
      p_schedule_type: 'weekdays',
      p_weekdays: [1, 3, 5],
    }),
  );
  const result = await stats(ana, habit);
  assert.equal(result.current_streak, 3);
  assert.equal(result.best_streak, 3);
});

test('checking in and undoing move the streak', async () => {
  const habit = await ok(ana.client.rpc('create_habit', base));
  const today = (await ok(ana.client.rpc('check_in', { p_habit_id: habit.id, p_date: habit.start_date })))
    .local_date;
  let result = await stats(ana, habit);
  assert.equal(result.current_streak, 1);
  assert.equal(result.streak_end, today);

  await ok(ana.client.rpc('undo_check_in', { p_habit_id: habit.id, p_date: today }));
  result = await stats(ana, habit);
  assert.equal(result.current_streak, 0);
  assert.equal(result.streak_end, null);
  assert.equal(result.total_completions, 0);
});

test('stats are visible to the circles a habit is shared with, and read-only', async () => {
  const habit = await ok(ana.client.rpc('create_habit', { ...base, p_circle_ids: [circle.id] }));
  assert.ok(await stats(ana, habit));
  assert.ok(await stats(ben, habit));
  assert.equal(await stats(cy, habit), undefined);

  await failure(ana.client.from('habit_stats').update({ best_streak: 999 }).eq('habit_id', habit.id));
  await failure(ana.client.from('habit_stats').delete().eq('habit_id', habit.id));
  assert.equal((await stats(ana, habit)).best_streak, 0);
});
