import assert from 'node:assert/strict';
import { test } from 'node:test';

import { LEVELS, levelForXp } from './levels.ts';

test('a new person is a Seed with a full level ahead', () => {
  assert.deepEqual(levelForXp(0), { level: 1, title: 'Seed', xpToNext: 100, progress: 0 });
});

test('a level starts exactly at its threshold', () => {
  assert.equal(levelForXp(99).title, 'Seed');
  assert.equal(levelForXp(100).title, 'Sprout');
  assert.equal(levelForXp(100).progress, 0);
});

test('progress is the share of the current level completed', () => {
  // Sprout runs from 100 to 400.
  const info = levelForXp(250);
  assert.equal(info.level, 2);
  assert.equal(info.xpToNext, 150);
  assert.equal(info.progress, 0.5);
});

test('the top level has nothing after it', () => {
  const top = LEVELS[LEVELS.length - 1];
  assert.deepEqual(levelForXp(top.minXp + 5000), {
    level: LEVELS.length,
    title: top.title,
    xpToNext: null,
    progress: 1,
  });
});
