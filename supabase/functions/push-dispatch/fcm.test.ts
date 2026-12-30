import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  androidMessage,
  base64Url,
  pemToDer,
  readFcmResponse,
  summarize,
  type ClaimedPush,
  type PushToken,
} from './fcm.ts';

const android: PushToken = { id: 't1', platform: 'android', token: 'device-1', web_keys: null };
const web: PushToken = { id: 't2', platform: 'web', token: 'https://push.example/x', web_keys: {} };

const push = (tokens: PushToken[]): ClaimedPush => ({
  notification_id: 'n1',
  type: 'nudge',
  title: 'Ben nudged you',
  body: '🏃 Run: Go go go',
  circle_id: 'c1',
  habit_id: 'h1',
  event_id: null,
  nudge_id: 'g1',
  tokens,
});

test('an Android message carries the text and what to open', () => {
  const { message } = androidMessage(push([android]), 'device-1');
  assert.equal(message.token, 'device-1');
  assert.equal(message.data.title, 'Ben nudged you');
  assert.equal(message.data.message, '🏃 Run: Go go go');
  assert.equal(message.data.channelId, 'default');
  assert.equal(message.android.priority, 'HIGH');
  assert.deepEqual(JSON.parse(message.data.body), {
    notificationId: 'n1',
    type: 'nudge',
    circleId: 'c1',
    habitId: 'h1',
    eventId: null,
    nudgeId: 'g1',
  });
  // Every data value must be text.
  assert.ok(Object.values(message.data).every((value) => typeof value === 'string'));
});

test('responses are read as delivered, device gone, or failed', () => {
  assert.deepEqual(readFcmResponse(200, { name: 'projects/x/messages/1' }), { ok: true });
  assert.deepEqual(
    readFcmResponse(404, { error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } }),
    { ok: false, dead: true, note: 'fcm_unregistered' },
  );
  assert.deepEqual(
    readFcmResponse(400, { error: { status: 'INVALID_ARGUMENT' } }),
    { ok: false, dead: false, note: 'fcm_invalid_argument' },
  );
  assert.deepEqual(readFcmResponse(503, null), { ok: false, dead: false, note: 'fcm_503' });
});

test('a push is sent if any device took it', () => {
  const failed = { ok: false, dead: false, note: 'fcm_503' } as const;
  assert.deepEqual(summarize(push([android, android]), [failed, { ok: true }], true), {
    notification_id: 'n1',
    state: 'sent',
    note: null,
  });
  assert.deepEqual(summarize(push([android]), [failed], true), {
    notification_id: 'n1',
    state: 'failed',
    note: 'fcm_503',
  });
});

test('a push with nowhere to go is skipped, with the reason', () => {
  assert.equal(summarize(push([]), [], true).note, 'no_device');
  assert.equal(summarize(push([web]), [], true).note, 'no_supported_device');
  assert.equal(summarize(push([android]), [], false).note, 'push_not_configured');
  assert.equal(summarize(push([android]), [], false).state, 'skipped');
});

test('tokens are written in URL-safe base64 without padding', () => {
  assert.equal(base64Url('{"alg":"RS256"}'), 'eyJhbGciOiJSUzI1NiJ9');
  assert.equal(base64Url(new Uint8Array([251, 255, 254])), '-__-');
  assert.equal(base64Url('a'), 'YQ');
});

test('a PEM block is unwrapped to its bytes', () => {
  const pem = '-----BEGIN PRIVATE KEY-----\nAQID\nBAU=\n-----END PRIVATE KEY-----\n';
  assert.deepEqual([...pemToDer(pem)], [1, 2, 3, 4, 5]);
});
