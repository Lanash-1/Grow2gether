import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { XpEntry } from '../xp/history.ts';
import {
  finishedTheDay,
  freshEntries,
  gainFrom,
  levelUp,
  momentsFrom,
  newestAt,
} from './moments.ts';

let clock = 0;
function entry(kind: string, amount: number, label: string | null = null): XpEntry {
  clock += 1;
  return {
    id: `e${clock}`,
    kind,
    amount,
    label,
    local_date: '2026-12-30',
    created_at: `2026-12-30T10:00:${String(clock).padStart(2, '0')}Z`,
  };
}

test('only entries written since the last look are fresh', () => {
  const a = entry('checkin', 10);
  const b = entry('checkin', 10);
  assert.deepEqual(freshEntries([b, a], newestAt([a])), [b]);
  assert.deepEqual(freshEntries([b, a], newestAt([b, a])), []);
  assert.deepEqual(freshEntries([b, a], newestAt([])), [b, a]);
  assert.deepEqual(freshEntries([], newestAt([])), []);
});

test('an older entry that comes into view when XP is taken back is not fresh', () => {
  const old = entry('checkin', 10);
  const kept = entry('checkin', 10);
  const undone = entry('checkin', 10);
  // The window held the two newest; undoing one lets the oldest back in.
  const since = newestAt([undone, kept]);
  assert.deepEqual(freshEntries([kept, old], since), []);
});

test('entries written in one go share a time and are all fresh together', () => {
  const before = entry('checkin', 10);
  const checkin = { ...entry('checkin', 10), created_at: '2026-12-30T11:00:00Z' };
  const bonus = { ...entry('day_complete', 15), created_at: '2026-12-30T11:00:00Z' };
  assert.deepEqual(freshEntries([checkin, bonus, before], newestAt([before])), [checkin, bonus]);
});

test('a gain adds the entries up and names what they were for, latest first', () => {
  const checkin = entry('checkin', 10, '📚 Read');
  const day = entry('day_complete', 15);
  assert.deepEqual(gainFrom([checkin, day]), {
    amount: 25,
    reasons: ['Everything done for the day', 'Check-in'],
  });
});

test('a gain names each reason once and at most two of them', () => {
  const entries = [
    entry('checkin', 10),
    entry('checkin', 10),
    entry('day_complete', 15),
    entry('streak_milestone', 50, '📚 Read · 7-day streak'),
  ];
  assert.deepEqual(gainFrom(entries), {
    amount: 85,
    reasons: ['Streak milestone', 'Everything done for the day'],
  });
});

test('nothing gained is not a gain', () => {
  assert.equal(gainFrom([]), null);
});

test('finishing the day is read from its bonus', () => {
  assert.equal(finishedTheDay([entry('checkin', 10)]), false);
  assert.equal(finishedTheDay([entry('checkin', 10), entry('day_complete', 15)]), true);
});

test('a streak milestone becomes a moment named after the streak', () => {
  const streak = entry('streak_milestone', 50, '📚 Read · 7-day streak');
  assert.deepEqual(momentsFrom([entry('checkin', 10), streak]), [
    { key: streak.id, eyebrow: 'Streak', title: '7-day streak!', body: '📚 Read · +50 XP' },
  ]);
});

test('a habit with a dot in its title keeps its whole name', () => {
  const streak = entry('streak_milestone', 200, '🏃 Run · 5 km · 30-week streak');
  assert.deepEqual(momentsFrom([streak]), [
    { key: streak.id, eyebrow: 'Streak', title: '30-week streak!', body: '🏃 Run · 5 km · +200 XP' },
  ]);
});

test('a milestone without a label still reads well', () => {
  const streak = entry('streak_milestone', 50);
  assert.deepEqual(momentsFrom([streak]), [
    { key: streak.id, eyebrow: 'Streak', title: 'Streak milestone!', body: '+50 XP' },
  ]);
});

test('an achieved goal becomes a moment, and moments come oldest first', () => {
  const goal = entry('goal_achieved', 200, '🚀 Launch the site');
  const streak = entry('streak_milestone', 50, '📚 Read · 7-day streak');
  assert.deepEqual(
    momentsFrom([streak, goal]).map((moment) => moment.title),
    ['🚀 Launch the site', '7-day streak!'],
  );
});

test('crossing a level threshold is a level-up', () => {
  assert.equal(levelUp(80, 95, 'Leafy'), null);
  assert.deepEqual(levelUp(95, 105, 'Leafy'), {
    key: 'level:2',
    eyebrow: 'Level up',
    title: 'Level 2 · Sprout',
    body: 'Leafy is growing with you. 295 XP to the next level.',
  });
});

test('losing XP or staying put is not a level-up, and the top level says so', () => {
  assert.equal(levelUp(105, 95, 'Leafy'), null);
  assert.equal(levelUp(105, 105, 'Leafy'), null);
  assert.match(levelUp(6990, 7010, 'Leafy')?.body ?? '', /top level/);
});
