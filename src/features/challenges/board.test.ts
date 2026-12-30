import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { CheckinMark } from '../habits/schedule.ts';
import {
  challengeState,
  describeTerms,
  describeTiming,
  groupStreak,
  lastDay,
  recentDays,
  standingOf,
  tally,
  type ChallengeTerms,
  type Participant,
} from './board.ts';

// 4 Jan 2027 is a Monday.
const daily: ChallengeTerms = {
  kind: 'check',
  target: null,
  unit: null,
  schedule_type: 'daily',
  weekdays: null,
  times_per_week: null,
  start_date: '2027-01-04',
  end_date: null,
  ended_at: null,
};
const weekdays: ChallengeTerms = { ...daily, schedule_type: 'weekdays', weekdays: [1, 2, 3, 4, 5] };
const weekly: ChallengeTerms = { ...daily, schedule_type: 'weekly', times_per_week: 2 };

const marks = (...dates: string[]): CheckinMark[] =>
  dates.map((local_date) => ({ local_date, value: 1, completed: true }));

const person = (today: string, done: string[], joined = '2027-01-04'): Participant => ({
  habit: { start_date: joined },
  checkins: marks(...done),
  today,
});

test('a challenge is upcoming, running or ended', () => {
  assert.equal(challengeState(daily, '2027-01-03'), 'upcoming');
  assert.equal(challengeState(daily, '2027-01-04'), 'running');
  const january = { ...daily, end_date: '2027-01-31' };
  assert.equal(challengeState(january, '2027-01-31'), 'running');
  assert.equal(challengeState(january, '2027-02-01'), 'ended');
  assert.equal(challengeState({ ...daily, ended_at: '2027-01-10T08:00:00Z' }, '2027-01-10'), 'ended');
});

test('the last day is the earlier of the set one and the day it was stopped', () => {
  assert.equal(lastDay(daily, 'UTC'), null);
  assert.equal(lastDay({ ...daily, end_date: '2027-01-31' }, 'UTC'), '2027-01-31');
  const stopped = { ...daily, end_date: '2027-01-31', ended_at: '2027-01-10T20:00:00Z' };
  assert.equal(lastDay(stopped, 'UTC'), '2027-01-10');
  // Already the 11th in Kolkata.
  assert.equal(lastDay(stopped, 'Asia/Kolkata'), '2027-01-11');
});

test('terms and timing read naturally', () => {
  assert.equal(describeTerms(daily), 'Every day');
  assert.equal(
    describeTerms({ ...weekdays, kind: 'count', target: 10000, unit: 'steps' }),
    'Weekdays · 10000 steps a day',
  );
  assert.equal(describeTerms(weekly), '2 times a week');

  assert.equal(describeTiming(daily, '2027-01-03', 'UTC'), 'Starts tomorrow');
  assert.equal(describeTiming(daily, '2026-12-30', 'UTC'), 'Starts Mon, 4 Jan');
  assert.equal(describeTiming(daily, '2027-01-06', 'UTC'), 'Day 3');
  const january = { ...daily, end_date: '2027-01-31' };
  assert.equal(describeTiming(january, '2027-01-06', 'UTC'), 'Day 3 of 28');
  assert.equal(describeTiming(january, '2027-02-03', 'UTC'), 'Ended 31 Jan 2027');
});

test('a standing counts what was asked, and today only once it is done', () => {
  // Three days in: two done, today open.
  const open = person('2027-01-06', ['2027-01-04', '2027-01-05']);
  assert.deepEqual(standingOf(daily, open, null), { done: 2, rate: 1, doneNow: false });

  const done = person('2027-01-06', ['2027-01-04', '2027-01-06']);
  assert.deepEqual(standingOf(daily, done, null), { done: 2, rate: 2 / 3, doneNow: true });

  // Joined on the third day: earlier days are not held against them.
  const late = person('2027-01-07', ['2027-01-06'], '2027-01-06');
  assert.deepEqual(standingOf(daily, late, null), { done: 1, rate: 1, doneNow: false });

  // Before the first day nothing is asked.
  assert.deepEqual(standingOf(daily, person('2027-01-02', []), null), {
    done: 0,
    rate: null,
    doneNow: null,
  });
});

test('days off are not asked, and an ended challenge has no open day', () => {
  // Saturday: nothing asked today; Monday to Friday, four done.
  const sat = person('2027-01-09', ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-08']);
  assert.deepEqual(standingOf(weekdays, sat, null), { done: 4, rate: 0.8, doneNow: null });

  // Ended on the 6th: the unfinished last day counts against.
  const after = person('2027-01-09', ['2027-01-04', '2027-01-05']);
  assert.deepEqual(standingOf(daily, after, '2027-01-06'), { done: 2, rate: 2 / 3, doneNow: null });
});

test('a challenge counted by the week is judged week by week', () => {
  // First week met (2 of 2), second week one so far on its Wednesday.
  const p = person('2027-01-13', ['2027-01-05', '2027-01-07', '2027-01-12']);
  assert.deepEqual(standingOf(weekly, p, null), { done: 1, rate: 1, doneNow: false });

  // Met this week too.
  const q = person('2027-01-13', ['2027-01-05', '2027-01-07', '2027-01-11', '2027-01-12']);
  assert.deepEqual(standingOf(weekly, q, null), { done: 2, rate: 1, doneNow: true });

  // A closed week with one of two counts half.
  const r = person('2027-01-13', ['2027-01-05']);
  assert.deepEqual(standingOf(weekly, r, null), { done: 0, rate: 0.5, doneNow: false });
});

test('recent days end on today, or on the last day once the challenge is over', () => {
  const p = person('2027-01-07', ['2027-01-04', '2027-01-06']);
  assert.deepEqual(
    recentDays(daily, p, null, 5).map((day) => `${day.date.slice(8)}:${day.cell}`),
    ['03:outside', '04:done', '05:missed', '06:done', '07:open'],
  );
  assert.deepEqual(
    recentDays(daily, { ...p, today: '2027-01-20' }, '2027-01-06', 3).map((day) => day.cell),
    ['done', 'missed', 'done'],
  );
  const half: Participant = {
    ...p,
    checkins: [{ local_date: '2027-01-07', value: 3, completed: false }],
  };
  assert.deepEqual(
    recentDays(weekdays, { ...half, today: '2027-01-10' }, null, 4).map((day) => day.cell),
    ['partial', 'missed', 'off', 'off'],
  );
});

test('the tally counts who has finished of those asked now', () => {
  const people = [
    person('2027-01-06', ['2027-01-06']),
    person('2027-01-06', []),
    // Has not started yet where they live.
    person('2027-01-03', []),
  ];
  assert.deepEqual(tally(daily, people, null), { done: 1, asked: 2 });
});

test('the group streak counts days everyone finished, leaving an open day out', () => {
  const all = ['2027-01-04', '2027-01-05', '2027-01-06'];
  const ana = person('2027-01-07', [...all, '2027-01-07']);
  const ben = person('2027-01-07', all);
  // Today is still open for Ben: three days stand.
  assert.equal(groupStreak(daily, [ana, ben], null), 3);
  // Both done today.
  assert.equal(groupStreak(daily, [ana, { ...ben, checkins: ana.checkins }], null), 4);
  // Ben missed the 5th: only the 6th stands.
  assert.equal(
    groupStreak(daily, [ana, person('2027-01-07', ['2027-01-04', '2027-01-06'])], null),
    1,
  );
  // Cy joined on the 6th and is not asked for earlier days.
  const cy = person('2027-01-07', ['2027-01-06', '2027-01-07'], '2027-01-06');
  assert.equal(groupStreak(daily, [ana, cy], null), 4);
  assert.equal(groupStreak(daily, [], null), 0);
});

test('the group streak follows time zones and the last day', () => {
  // Ana is already on the 7th; Ben, a day behind, has finished his 6th.
  const ana = person('2027-01-07', ['2027-01-04', '2027-01-05', '2027-01-06']);
  const ben = person('2027-01-06', ['2027-01-04', '2027-01-05', '2027-01-06']);
  assert.equal(groupStreak(daily, [ana, ben], null), 3);

  // Over since the 6th, which Ben never finished.
  const slow = person('2027-01-09', ['2027-01-04', '2027-01-05']);
  assert.equal(groupStreak(daily, [{ ...ana, today: '2027-01-09' }, slow], '2027-01-06'), 0);
});

test('the group streak of a weekly challenge counts weeks', () => {
  const first = ['2027-01-05', '2027-01-07'];
  const ana = person('2027-01-13', [...first, '2027-01-11', '2027-01-12']);
  const ben = person('2027-01-13', [...first, '2027-01-12']);
  // This week is still open for Ben.
  assert.equal(groupStreak(weekly, [ana, ben], null), 1);
  assert.equal(groupStreak(weekly, [ana, { ...ben, checkins: ana.checkins }], null), 2);
  assert.equal(groupStreak(weekly, [ana, person('2027-01-13', ['2027-01-05'])], null), 0);
});
