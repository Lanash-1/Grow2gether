import assert from 'node:assert/strict';
import { test } from 'node:test';

import { linkFor } from './links.ts';

const circle = 'c1';
const habit = 'h1';

test('alerts about the person\'s own habits open Today', () => {
  for (const type of ['nudge', 'reminder', 'end_of_day', 'streak_at_risk']) {
    assert.equal(linkFor({ type, circle_id: circle, habit_id: habit }), '/');
    assert.equal(linkFor({ type, circle_id: null, habit_id: null }), '/');
  }
});

test('news about a post opens the circle on its feed', () => {
  for (const type of ['reaction', 'comment', 'friend_milestone', 'member_joined']) {
    assert.deepEqual(linkFor({ type, circle_id: circle, habit_id: habit }), {
      pathname: '/circles/[id]',
      params: { id: circle, view: 'feed' },
    });
  }
});

test('anything else opens the circle or habit it names, if it names one', () => {
  assert.deepEqual(linkFor({ type: 'nudge_reply', circle_id: circle, habit_id: habit }), {
    pathname: '/circles/[id]',
    params: { id: circle },
  });
  assert.deepEqual(linkFor({ type: 'weekly_recap', circle_id: null, habit_id: habit }), {
    pathname: '/habits/[id]',
    params: { id: habit },
  });
  assert.equal(linkFor({ type: 'weekly_recap', circle_id: null, habit_id: null }), null);
});
