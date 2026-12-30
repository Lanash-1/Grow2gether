import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { CheckinMark, HabitSchedule } from './schedule.ts';
import { calendarWeeks, completionRate, liveStreak, streakUnit } from './streaks.ts';

// 2026-12-28 is a Monday.
const MON = '2026-12-28';
const TUE = '2026-12-29';
const WED = '2026-12-30';
const THU = '2026-12-31';

function habit(changes: Partial<HabitSchedule> = {}): HabitSchedule {
  return {
    schedule_type: 'daily',
    weekdays: null,
    times_per_week: null,
    start_date: '2026-10-01',
    archived_at: null,
    ...changes,
  };
}

const done = (local_date: string): CheckinMark => ({ local_date, value: 1, completed: true });
const partial = (local_date: string): CheckinMark => ({ local_date, value: 1, completed: false });
const run = (length: number, end: string | null) => ({
  current_streak: length,
  streak_end: end,
  best_streak: length,
});

test('no stats or an empty run means no streak', () => {
  assert.equal(liveStreak(habit(), null, WED), 0);
  assert.equal(liveStreak(habit(), run(0, null), WED), 0);
});

test('a daily streak is alive if it reached today or yesterday', () => {
  assert.equal(liveStreak(habit(), run(5, WED), WED), 5);
  assert.equal(liveStreak(habit(), run(5, TUE), WED), 5); // today can still be done
  assert.equal(liveStreak(habit(), run(5, MON), WED), 0); // Tuesday was missed
});

test('days off keep a weekday streak alive', () => {
  const gym = habit({ schedule_type: 'weekdays', weekdays: [1, 3, 5] });
  // Last done on Monday; Tuesday is a day off, Wednesday is today.
  assert.equal(liveStreak(gym, run(3, MON), WED), 3);
  // On Thursday, Wednesday has gone by unfinished.
  assert.equal(liveStreak(gym, run(3, MON), THU), 0);
  // Done on Friday the week before, checked on the Monday after a free weekend.
  assert.equal(liveStreak(gym, run(3, '2026-12-25'), MON), 3);
});

test('a weekly streak is alive through the week after its last met week', () => {
  const runs = habit({ schedule_type: 'weekly', times_per_week: 2 });
  assert.equal(liveStreak(runs, run(4, MON), WED), 4); // this week already met
  assert.equal(liveStreak(runs, run(4, '2026-12-21'), WED), 4); // last week met, this one open
  assert.equal(liveStreak(runs, run(4, '2026-12-21'), '2027-01-03'), 4); // still open on Sunday
  assert.equal(liveStreak(runs, run(4, '2026-12-14'), WED), 0); // last week was missed
});

test('an archived habit has no live streak', () => {
  assert.equal(liveStreak(habit({ archived_at: '2026-12-29T00:00:00Z' }), run(5, WED), WED), 0);
});

test('streaks are counted in days, or weeks for weekly habits', () => {
  assert.equal(streakUnit(habit(), 1), 'day');
  assert.equal(streakUnit(habit(), 3), 'days');
  assert.equal(streakUnit(habit({ schedule_type: 'weekly', times_per_week: 2 }), 1), 'week');
  assert.equal(streakUnit(habit({ schedule_type: 'weekly', times_per_week: 2 }), 2), 'weeks');
});

test('completion rate is done over scheduled, leaving an unfinished today out', () => {
  const young = habit({ start_date: MON });
  assert.equal(completionRate(young, [done(MON), done(TUE)], WED), 1); // today still open
  assert.equal(completionRate(young, [done(MON), done(TUE), done(WED)], WED), 1);
  assert.equal(completionRate(young, [done(MON)], WED), 0.5);
  assert.equal(completionRate(young, [done(MON), partial(TUE)], WED), 0.5);
  assert.equal(completionRate(young, [], WED), 0);
});

test('completion rate is unknown before anything was scheduled', () => {
  assert.equal(completionRate(habit({ start_date: WED }), [], WED), null);
  assert.equal(completionRate(habit({ start_date: THU }), [], WED), null);
  const gym = habit({ schedule_type: 'weekdays', weekdays: [5], start_date: MON });
  assert.equal(completionRate(gym, [], WED), null);
});

test('completion rate looks back a limited number of days', () => {
  // Done every day of the last 10, nothing before: 100% over 10 days, 1 in 3 over 30.
  const recent = Array.from({ length: 10 }, (_, i) => done(`2026-12-${21 + i}`));
  assert.equal(completionRate(habit(), recent, WED, 10), 1);
  assert.equal(completionRate(habit(), recent, WED, 30), 10 / 30);
});

test('completion rate only counts scheduled weekdays', () => {
  const gym = habit({ schedule_type: 'weekdays', weekdays: [1, 3], start_date: '2026-12-21' });
  // Mon 21 done, Wed 23 missed, Mon 28 done, Wed 30 is today and open.
  assert.equal(completionRate(gym, [done('2026-12-21'), done(MON)], WED), 2 / 3);
});

test('weekly completion gives part credit and waits for the current week', () => {
  const runs = habit({ schedule_type: 'weekly', times_per_week: 2, start_date: '2026-12-14' });
  // Week of 14 Dec: 2 of 2. Week of 21 Dec: 1 of 2. This week: 1 so far, not counted.
  const marks = [done('2026-12-14'), done('2026-12-16'), done('2026-12-22'), done(MON)];
  assert.equal(completionRate(runs, marks, WED), 0.75);
  // Once this week is met it counts, and extra runs earn nothing more.
  assert.equal(completionRate(runs, [...marks, done(TUE), done(WED)], WED), (1 + 0.5 + 1) / 3);
  // Only an unfinished current week: nothing to judge yet.
  assert.equal(completionRate(habit({ ...runs, start_date: MON }), [done(MON)], WED), null);
});

test('the calendar ends with the current week and marks each day', () => {
  const young = habit({ start_date: '2026-12-22' });
  const weeks = calendarWeeks(young, [done('2026-12-22'), partial('2026-12-24'), done(MON)], WED, 2);

  assert.equal(weeks.length, 2);
  assert.deepEqual(
    weeks[0].map((day) => day.date),
    ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'],
  );
  assert.deepEqual(
    weeks[0].map((day) => day.cell),
    ['outside', 'done', 'missed', 'partial', 'missed', 'missed', 'missed'],
  );
  assert.deepEqual(
    weeks[1].map((day) => day.cell),
    ['done', 'missed', 'open', 'outside', 'outside', 'outside', 'outside'],
  );
});

test('the calendar shows days off, and never marks a weekly habit as missed', () => {
  const gym = habit({ schedule_type: 'weekdays', weekdays: [1, 3] });
  assert.deepEqual(
    calendarWeeks(gym, [done(MON)], WED, 1)[0].map((day) => day.cell),
    ['done', 'off', 'open', 'outside', 'outside', 'outside', 'outside'],
  );

  const runs = habit({ schedule_type: 'weekly', times_per_week: 2 });
  assert.deepEqual(
    calendarWeeks(runs, [done(TUE)], WED, 1)[0].map((day) => day.cell),
    ['off', 'done', 'off', 'outside', 'outside', 'outside', 'outside'],
  );
});
