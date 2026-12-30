import assert from 'node:assert/strict';
import { test } from 'node:test';

import { keyBytes, sameBytes, targetOf } from './target.ts';

test('a push delivered as fields names what to open', () => {
  const fields = { type: 'chat', circleId: 'c1', habitId: null, notificationId: 'n1' };
  assert.deepEqual(targetOf(fields), { type: 'chat', circle_id: 'c1', habit_id: null });
});

test('a push delivered as JSON text under body is read the same way', () => {
  const body = JSON.stringify({ type: 'nudge', circleId: 'c1', habitId: 'h1' });
  assert.deepEqual(targetOf({ title: 'Ben nudged you', body }), {
    type: 'nudge',
    circle_id: 'c1',
    habit_id: 'h1',
  });
});

test('anything that is not a push of ours opens nothing', () => {
  assert.equal(targetOf(undefined), null);
  assert.equal(targetOf(null), null);
  assert.equal(targetOf('nudge'), null);
  assert.equal(targetOf({}), null);
  assert.equal(targetOf({ circleId: 'c1' }), null);
  assert.equal(targetOf({ body: 'not json' }), null);
  assert.equal(targetOf({ body: '"text"' }), null);
  assert.equal(targetOf({ body: 'null' }), null);
});

test('a key is read from URL-safe base64, and compared byte by byte', () => {
  assert.deepEqual([...(keyBytes('-__-') ?? [])], [251, 255, 254]);
  assert.equal(keyBytes(''), null);
  assert.equal(keyBytes('not a key!'), null);
  assert.equal(keyBytes('+/+/'), null);

  const key = keyBytes('AQID')!;
  assert.ok(sameBytes(new Uint8Array([1, 2, 3]).buffer, key));
  assert.equal(sameBytes(new Uint8Array([1, 2, 4]).buffer, key), false);
  assert.equal(sameBytes(new Uint8Array([1, 2]).buffer, key), false);
  assert.equal(sameBytes(null, key), false);
});
