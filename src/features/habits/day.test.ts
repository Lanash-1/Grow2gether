import assert from 'node:assert/strict';
import { test } from 'node:test';

import { summarizeDay, type TrackedHabit } from './day.ts';
import type { CheckinMark } from './schedule.ts';

// 2026-12-28 is a Monday.
const MON = '2026-12-28';
const TUE = '2026-12-29';
const WED = '2026-12-30';
const NOON = 12;
const LATE = 21;

const done = (local_date: string): CheckinMark => ({ local_date, value: 1, completed: true });

type Named = TrackedHabit & { name: string };

function habit(name: string, changes: Partial<Named> = {}): Named {
  return {
    name,
    schedule_type: 'daily',
    weekdays: null,
    times_per_week: null,
    start_date: '2026-10-01',
    archived_at: null,
    checkins: [],
    stats: null,
    ...changes,
  };
}

const names = (entries: { habit: Named }[]) => entries.map((entry) => entry.habit.name);

test('habits are sorted into to do, done and met for the week', () => {
  const day = summarizeDay(
    [
      habit('read', { checkins: [done(TUE), done(WED)] }),
      habit('water', { checkins: [done(TUE)] }),
      habit('run', { schedule_type: 'weekly', times_per_week: 1, checkins: [done(MON)] }),
      habit('gym', { schedule_type: 'weekdays', weekdays: [1], checkins: [done(MON)] }),
      habit('old', { archived_at: '2026-12-01T00:00:00Z' }),
    ],
    WED,
    NOON,
  );

  assert.deepEqual(names(day.entries), ['read', 'water', 'run', 'gym']);
  assert.deepEqual(names(day.done), ['read']);
  assert.deepEqual(names(day.todo), ['water']);
  assert.deepEqual(names(day.extra), ['run']);
  assert.equal(day.expected, 2);
  assert.equal(day.allDone, false);
});

test('yesterday lists what was left unfinished', () => {
  const day = summarizeDay(
    [
      habit('read', { checkins: [done(TUE)] }),
      habit('water'),
      habit('new', { start_date: WED }),
      habit('run', { schedule_type: 'weekly', times_per_week: 2 }),
    ],
    WED,
    NOON,
  );
  assert.deepEqual(names(day.missed), ['water', 'run']);
});

test('finishing everything is a celebration', () => {
  const day = summarizeDay([habit('read', { checkins: [done(TUE), done(WED)] })], WED, LATE);
  assert.equal(day.allDone, true);
  assert.equal(day.mood, 'celebrating');
});

test('unfinished habits worry the character in the evening', () => {
  const habits = [habit('read', { checkins: [done(TUE)] })];
  assert.equal(summarizeDay(habits, WED, 19).mood, 'idle');
  assert.equal(summarizeDay(habits, WED, 20).mood, 'worried');
});

test('a streak of seven fires the character up', () => {
  const stats = { current_streak: 7, streak_end: TUE, best_streak: 9 };
  const day = summarizeDay([habit('read', { checkins: [done(TUE)], stats })], WED, NOON);
  assert.equal(day.topStreak, 7);
  assert.equal(day.entries[0].streak, 7);
  assert.equal(day.mood, 'fired_up');

  const short = { current_streak: 6, streak_end: TUE, best_streak: 9 };
  assert.equal(
    summarizeDay([habit('read', { checkins: [done(TUE)], stats: short })], WED, NOON).mood,
    'idle',
  );
});

test('a miss yesterday leaves the character down', () => {
  assert.equal(summarizeDay([habit('read')], WED, NOON).mood, 'down');
});

test('a weekly habit is only a miss once its week has closed', () => {
  const run = habit('run', { schedule_type: 'weekly', times_per_week: 2 });
  // Wednesday: the week still has room.
  assert.equal(summarizeDay([run], WED, NOON).mood, 'idle');
  // Monday: last week closed unmet.
  assert.equal(summarizeDay([run], '2027-01-04', NOON).mood, 'down');
});

test('nothing due is an easy day', () => {
  const day = summarizeDay([habit('gym', { schedule_type: 'weekdays', weekdays: [5] })], WED, LATE);
  assert.equal(day.expected, 0);
  assert.equal(day.allDone, false);
  assert.equal(day.mood, 'idle');
});
