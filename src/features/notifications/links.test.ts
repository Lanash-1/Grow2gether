import assert from 'node:assert/strict';
import { test } from 'node:test';

import { linkFor } from './links.ts';

const circle = 'c1';
const habit = 'h1';

test('alerts about the person\'s own habits open Today', () => {
  for (const type of ['nudge', 'reminder', 'end_of_day', 'streak_at_risk', 'last_one_pending']) {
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

test('a new challenge opens the challenge, or the circle\'s challenges from a push', () => {
  const target = { type: 'new_challenge', circle_id: circle, habit_id: null };
  assert.deepEqual(linkFor({ ...target, challenge_id: 'x1' }), {
    pathname: '/circles/[id]/challenges/[challengeId]',
    params: { id: circle, challengeId: 'x1' },
  });
  assert.deepEqual(linkFor(target), {
    pathname: '/circles/[id]',
    params: { id: circle, view: 'challenges' },
  });
});

test('a chat message opens the circle\'s chat', () => {
  assert.deepEqual(linkFor({ type: 'chat', circle_id: circle, habit_id: null }), {
    pathname: '/circles/[id]/chat',
    params: { id: circle },
  });
});

test('the weekly recap opens last week on the circle’s leaderboard', () => {
  assert.deepEqual(linkFor({ type: 'weekly_recap', circle_id: circle, habit_id: null }), {
    pathname: '/circles/[id]',
    params: { id: circle, view: 'ranks', week: 'last' },
  });
});

test('anything else opens the circle or habit it names, if it names one', () => {
  assert.deepEqual(linkFor({ type: 'nudge_reply', circle_id: circle, habit_id: habit }), {
    pathname: '/circles/[id]',
    params: { id: circle },
  });
  assert.deepEqual(linkFor({ type: 'something_new', circle_id: null, habit_id: habit }), {
    pathname: '/habits/[id]',
    params: { id: habit },
  });
  assert.equal(linkFor({ type: 'something_new', circle_id: null, habit_id: null }), null);
});
