import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  NotReadyError,
  cacheKeyFor,
  goesOutAsNobody,
  isKept,
  isTransient,
  othersCacheKeys,
  readStoredSession,
  retryDelay,
  sessionStorageKey,
} from './rules.ts';

test('what every tab needs is saved; feeds, chats and photo links are not', () => {
  assert.equal(isKept(['habits', 'mine', 'u1', '2026-12-30']), true);
  assert.equal(isKept(['profile', 'u1']), true);
  assert.equal(isKept(['circles']), true);
  assert.equal(isKept(['goals', 'mine']), true);
  assert.equal(isKept(['inbox']), true);

  assert.equal(isKept(['feed', 'c1']), false);
  assert.equal(isKept(['chat', 'c1']), false);
  assert.equal(isKept(['leaderboard', 'c1', 'this']), false);
  assert.equal(isKept(['photo-url', 'u1/h1/x.jpg']), false);
  assert.equal(isKept(['xp', 'latest', 'u1']), false);
  assert.equal(isKept(['push-status']), false);
  assert.equal(isKept([]), false);
  assert.equal(isKept([{ habits: true }]), false);
});

test('a request that never reached the server is worth sending again', () => {
  // What the database client reports when the request fails on the way.
  const offline = (message: string) => ({ message, details: '', hint: '', code: '' });
  assert.equal(isTransient(offline('TypeError: Network request failed')), true);
  assert.equal(isTransient(offline('TypeError: Failed to fetch')), true);
  assert.equal(isTransient(offline('TypeError: Load failed')), true);
  const firefox = 'TypeError: NetworkError when attempting to fetch resource.';
  assert.equal(isTransient(offline(firefox)), true);
  assert.equal(isTransient(offline('AbortError: The operation was aborted.')), true);
  assert.equal(isTransient(new TypeError('fetch failed')), true);
  assert.equal(isTransient(new NotReadyError('no session yet')), true);
  assert.equal(isTransient({ name: 'AuthRetryableFetchError', message: 'x', status: 0 }), true);
});

test('an answer from the server is final, whatever it says', () => {
  assert.equal(isTransient({ code: 'P0001', message: 'That habit is archived.' }), false);
  const denied = { code: '42501', message: 'permission denied for function check_in' };
  assert.equal(isTransient(denied), false);
  // A refusal that happens to mention the network is still a refusal.
  assert.equal(isTransient({ code: 'P0001', message: 'Could not fetch the habit.' }), false);
  assert.equal(isTransient({ code: 'PGRST301', message: 'JWT expired' }), false);
  assert.equal(isTransient(new Error('Something else')), false);
  assert.equal(isTransient(null), false);
  assert.equal(isTransient('network'), false);
});

test('a request with the public key in place of a session is spotted', () => {
  const base = 'https://abcdefgh.supabase.co';
  const asNobody = 'Bearer public-key';
  const deleting = `${base}/functions/v1/delete-account`;
  assert.equal(goesOutAsNobody(`${base}/rest/v1/habits?select=*`, asNobody, 'public-key'), true);
  assert.equal(goesOutAsNobody(`${base}/rest/v1/rpc/check_in`, asNobody, 'public-key'), true);
  assert.equal(goesOutAsNobody(deleting, asNobody, 'public-key'), true);
  assert.equal(goesOutAsNobody(`${base}/storage/v1/object/sign/x`, asNobody, 'public-key'), true);

  // A signed-in person's own token.
  assert.equal(goesOutAsNobody(`${base}/rest/v1/habits`, 'Bearer eyJhbGciOi', 'public-key'), false);
  // Signing in and renewing a session are done with the public key.
  const renewal = `${base}/auth/v1/token?grant_type=refresh_token`;
  assert.equal(goesOutAsNobody(renewal, asNobody, 'public-key'), false);
  assert.equal(goesOutAsNobody(`${base}/rest/v1/habits`, null, 'public-key'), false);
});

test('retries back off from a second to half a minute', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 20].map(retryDelay), [
    1000, 2000, 4000, 8000, 16000, 30000, 30000, 30000,
  ]);
});

test('a stored session is read only if it is one', () => {
  const session = { access_token: 'a', refresh_token: 'r', expires_at: 1, user: { id: 'u1' } };
  assert.deepEqual(readStoredSession(JSON.stringify(session)), session);

  assert.equal(readStoredSession(null), null);
  assert.equal(readStoredSession(''), null);
  assert.equal(readStoredSession('not json'), null);
  assert.equal(readStoredSession('null'), null);
  assert.equal(readStoredSession('"text"'), null);
  assert.equal(readStoredSession(JSON.stringify({ ...session, user: null })), null);
  assert.equal(readStoredSession(JSON.stringify({ ...session, user: {} })), null);
  assert.equal(readStoredSession(JSON.stringify({ ...session, refresh_token: undefined })), null);
  assert.equal(readStoredSession(JSON.stringify({ ...session, access_token: 5 })), null);
});

test('the session is looked for where the sign-in library keeps it', () => {
  assert.equal(sessionStorageKey('https://abcdefgh.supabase.co'), 'sb-abcdefgh-auth-token');
  assert.equal(sessionStorageKey('http://127.0.0.1:54321'), 'sb-127-auth-token');
});

test('saved data is kept per person, and other people’s is found for removal', () => {
  assert.equal(cacheKeyFor('u1'), 'grow2gether-cache-u1');
  const keys = [
    'grow2gether-cache-u1',
    'grow2gether-cache-u2',
    'grow2gether-cache-u11',
    'sb-abcdefgh-auth-token',
    'something-else',
  ];
  assert.deepEqual(othersCacheKeys(keys, 'u1'), ['grow2gether-cache-u2', 'grow2gether-cache-u11']);
  assert.deepEqual(othersCacheKeys([], 'u1'), []);
});
