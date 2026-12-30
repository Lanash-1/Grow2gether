import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  describeStanding,
  highlights,
  ordinal,
  parseRecap,
  percentOf,
  split,
  weekLabel,
  type Standing,
} from './standings.ts';

const standing = (
  user_id: string,
  scheduled: number,
  done: number,
  checkins: number,
  rank: number | null,
): Standing => ({ user_id, scheduled, done, checkins, rank });

test('a score is the share of what was planned, in whole percent', () => {
  assert.equal(percentOf({ scheduled: 13, done: 9 }), 69);
  assert.equal(percentOf({ scheduled: 7, done: 7 }), 100);
  assert.equal(percentOf({ scheduled: 8, done: 1 }), 13);
  assert.equal(percentOf({ scheduled: 0, done: 0 }), 0);
});

test('places are spelled the way they are said', () => {
  assert.deepEqual(
    [1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal),
    ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th'],
  );
});

test('a week is named by its first and last day', () => {
  assert.equal(weekLabel('2026-12-21'), '21–27 Dec');
  assert.equal(weekLabel('2026-12-28'), '28 Dec – 3 Jan');
  assert.equal(weekLabel('2027-02-01'), '1–7 Feb');
});

test('the board lists ranked members best first, then the rest', () => {
  const board = split([
    standing('cy', 2, 1, 1, null),
    standing('ana', 13, 9, 10, 2),
    standing('eve', 0, 0, 0, null),
    standing('ben', 5, 4, 4, 1),
  ]);
  assert.deepEqual(board.ranked.map((s) => s.user_id), ['ben', 'ana']);
  assert.deepEqual(board.unranked.map((s) => s.user_id), ['cy', 'eve']);
});

test('a member is described by what they did, or what they still need', () => {
  assert.equal(describeStanding(standing('ana', 13, 9, 10, 2)), '9 of 13 done');
  assert.equal(describeStanding(standing('cy', 2, 1, 1, null)), '1 of 2 done · 1 more to be ranked');
  assert.equal(describeStanding(standing('eve', 0, 0, 0, null)), 'Nothing planned yet');
});

const stored = {
  standings: [
    { user_id: 'ben', scheduled: 5, done: 4, checkins: 4, rank: 1 },
    { user_id: 'ana', scheduled: 13, done: 9, checkins: 10, rank: 2 },
    { user_id: 'cy', scheduled: 2, done: 1, checkins: 1, rank: null },
  ],
  longest_streak: { user_id: 'ben', emoji: '📓', title: 'Journal', streak: 5, unit: 'day' },
  most_improved: { user_id: 'ana', from: 30, to: 69 },
  most_supportive: { user_id: 'ben', count: 3 },
  needs_push: ['dee', 'cy'],
};

test('a stored recap is read as it was written', () => {
  const recap = parseRecap(stored);
  assert.deepEqual(recap.standings[1], standing('ana', 13, 9, 10, 2));
  assert.equal(recap.standings[2].rank, null);
  assert.deepEqual(recap.longestStreak, {
    user_id: 'ben',
    emoji: '📓',
    title: 'Journal',
    streak: 5,
    unit: 'day',
  });
  assert.deepEqual(recap.mostImproved, { user_id: 'ana', from: 30, to: 69 });
  assert.deepEqual(recap.mostSupportive, { user_id: 'ben', count: 3 });
  assert.deepEqual(recap.needsPush, ['dee', 'cy']);
});

test('a recap with parts missing or misshapen still reads', () => {
  assert.deepEqual(parseRecap(null), {
    standings: [],
    longestStreak: null,
    mostImproved: null,
    mostSupportive: null,
    needsPush: [],
  });
  const recap = parseRecap({
    standings: [{ user_id: 'ana' }, { scheduled: 3 }, 'nonsense'],
    longest_streak: null,
    most_improved: 'soon',
    needs_push: ['dee', 7],
  });
  assert.deepEqual(recap.standings, [standing('ana', 0, 0, 0, null)]);
  assert.equal(recap.mostImproved, null);
  assert.deepEqual(recap.needsPush, ['dee']);
});

test('highlights name the people the circle still knows', () => {
  const names: Record<string, string> = { ana: 'Ana', ben: 'Ben', cy: 'Cy' };
  const lines = highlights(parseRecap(stored), (id) => names[id]);
  assert.deepEqual(
    lines.map((line) => `${line.title}: ${line.detail}`),
    [
      'Longest streak: Ben · 5 days of 📓 Journal',
      'Most improved: Ana · up from 30% to 69%',
      'Most supportive: Ben · 3 cheers and nudges',
      // Dee has left the circle since.
      'Could use a cheer this week: Cy',
    ],
  );

  assert.deepEqual(highlights(parseRecap({ standings: stored.standings }), (id) => names[id]), []);
  const one = highlights(
    parseRecap({
      longest_streak: { user_id: 'ana', emoji: '🏊', title: 'Swim', streak: 2, unit: 'week' },
      most_supportive: { user_id: 'cy', count: 1 },
      needs_push: ['ana', 'ben', 'cy'],
    }),
    (id) => names[id],
  );
  assert.deepEqual(
    one.map((line) => line.detail),
    ['Ana · 2 weeks of 🏊 Swim', 'Cy · 1 cheer or nudge', 'Ana, Ben and Cy'],
  );
});
