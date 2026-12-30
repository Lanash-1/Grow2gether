import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  describeSchedule,
  formatAmount,
  isScheduledOn,
  statusOn,
  type CheckinMark,
  type HabitSchedule,
} from './schedule.ts';

// 2026-12-28 is a Monday.
const MON = '2026-12-28';
const WED = '2026-12-30';
const SUN = '2027-01-03';
const NEXT_MON = '2027-01-04';

function habit(changes: Partial<HabitSchedule> = {}): HabitSchedule {
  return {
    schedule_type: 'daily',
    weekdays: null,
    times_per_week: null,
    start_date: '2026-12-01',
    archived_at: null,
    ...changes,
  };
}

const done = (local_date: string): CheckinMark => ({ local_date, value: 1, completed: true });

test('a daily habit is scheduled every day from its start date', () => {
  assert.equal(isScheduledOn(habit(), WED), true);
  assert.equal(isScheduledOn(habit({ start_date: WED }), WED), true);
  assert.equal(isScheduledOn(habit({ start_date: WED }), MON), false);
});

test('an archived habit is never scheduled', () => {
  assert.equal(isScheduledOn(habit({ archived_at: '2026-12-29T10:00:00Z' }), WED), false);
});

test('a weekday habit is scheduled only on its days', () => {
  const gym = habit({ schedule_type: 'weekdays', weekdays: [1, 3, 5] });
  assert.equal(isScheduledOn(gym, MON), true);
  assert.equal(isScheduledOn(gym, WED), true);
  assert.equal(isScheduledOn(gym, SUN), false);
});

test('a daily habit is due until it is done', () => {
  assert.deepEqual(statusOn(habit(), [], WED), { done: false, value: 0, due: true, expected: true });
  assert.deepEqual(statusOn(habit(), [done(WED)], WED), {
    done: true,
    value: 1,
    due: false,
    expected: true,
  });
  // Yesterday's check-in says nothing about today.
  assert.equal(statusOn(habit(), [done(MON)], WED).due, true);
});

test('a count habit short of its target is recorded but not done', () => {
  const partial: CheckinMark = { local_date: WED, value: 3, completed: false };
  assert.deepEqual(statusOn(habit(), [partial], WED), {
    done: false,
    value: 3,
    due: true,
    expected: true,
  });
});

test('an unscheduled weekday is neither due nor expected', () => {
  const gym = habit({ schedule_type: 'weekdays', weekdays: [1] });
  assert.deepEqual(statusOn(gym, [], WED), { done: false, value: 0, due: false, expected: false });
});

test('a weekly habit is due until its count for the week is met', () => {
  const run = habit({ schedule_type: 'weekly', times_per_week: 2 });

  assert.deepEqual(statusOn(run, [], WED), {
    done: false,
    value: 0,
    due: true,
    expected: true,
    week: { done: 0, target: 2 },
  });

  // One of two done earlier this week: still wanted today.
  const one = statusOn(run, [done(MON)], WED);
  assert.equal(one.due, true);
  assert.deepEqual(one.week, { done: 1, target: 2 });

  // Met for the week without today: not due and not expected today.
  const met = statusOn(run, [done(MON), done('2026-12-29')], WED);
  assert.equal(met.due, false);
  assert.equal(met.expected, false);
  assert.equal(met.done, false);

  // Done today counts toward today's progress.
  const today = statusOn(run, [done(MON), done(WED)], WED);
  assert.equal(today.done, true);
  assert.equal(today.expected, true);
});

test('a weekly habit counts Monday to Sunday and starts over the next week', () => {
  const run = habit({ schedule_type: 'weekly', times_per_week: 1 });
  assert.deepEqual(statusOn(run, [done(MON)], SUN).week, { done: 1, target: 1 });
  assert.equal(statusOn(run, [done(MON)], SUN).due, false);
  assert.deepEqual(statusOn(run, [done(MON)], NEXT_MON).week, { done: 0, target: 1 });
  assert.equal(statusOn(run, [done(MON)], NEXT_MON).due, true);
});

test('partial amounts do not count toward a weekly total', () => {
  const run = habit({ schedule_type: 'weekly', times_per_week: 1 });
  const partial: CheckinMark = { local_date: MON, value: 2, completed: false };
  assert.deepEqual(statusOn(run, [partial], WED).week, { done: 0, target: 1 });
});

test('schedules are described in words', () => {
  assert.equal(describeSchedule(habit()), 'Every day');
  assert.equal(describeSchedule(habit({ schedule_type: 'weekdays', weekdays: [5, 1, 3] })), 'Mon, Wed, Fri');
  assert.equal(describeSchedule(habit({ schedule_type: 'weekdays', weekdays: [1, 2, 3, 4, 5] })), 'Weekdays');
  assert.equal(describeSchedule(habit({ schedule_type: 'weekdays', weekdays: [6, 7] })), 'Weekends');
  assert.equal(describeSchedule(habit({ schedule_type: 'weekdays', weekdays: [1, 2, 3, 4, 5, 6, 7] })), 'Every day');
  assert.equal(describeSchedule(habit({ schedule_type: 'weekly', times_per_week: 1 })), 'Once a week');
  assert.equal(describeSchedule(habit({ schedule_type: 'weekly', times_per_week: 3 })), '3 times a week');
});

test('amounts drop trailing zeros', () => {
  assert.equal(formatAmount(8), '8');
  assert.equal(formatAmount(2.5), '2.5');
  assert.equal(formatAmount(0.25), '0.25');
  assert.equal(formatAmount(1.005), '1');
});
