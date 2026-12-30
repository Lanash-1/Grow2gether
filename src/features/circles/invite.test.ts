import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  formatInviteCode,
  appInviteLink,
  inviteCodeFromScan,
  looksLikeInviteCode,
  inviteLink,
  normalizeInviteCode,
} from './invite.ts';

test('formats a code in two groups of four', () => {
  assert.equal(formatInviteCode('ABCD2345'), 'ABCD 2345');
});

test('normalizes typed codes', () => {
  assert.equal(normalizeInviteCode(' abcd-2345 '), 'ABCD2345');
  assert.equal(normalizeInviteCode(''), '');
});

test('reads the code from a scanned join link', () => {
  assert.equal(inviteCodeFromScan('https://example.com/join/ABCD2345'), 'ABCD2345');
  assert.equal(inviteCodeFromScan('grow2gether://join/abcd2345'), 'ABCD2345');
  assert.equal(inviteCodeFromScan('https://example.com/join/ABCD2345?ref=qr'), 'ABCD2345');
});

test('reads a bare code from a scan', () => {
  assert.equal(inviteCodeFromScan('ABCD 2345'), 'ABCD2345');
});

test('rejects scans that are not invites', () => {
  assert.equal(inviteCodeFromScan('https://example.com/'), null);
  assert.equal(inviteCodeFromScan('WIFI:S:home;T:WPA;P:secret;;'), null);
  // I, O, 0 and 1 are never part of a code.
  assert.equal(inviteCodeFromScan('ABCD1O0I'), null);
  assert.equal(inviteCodeFromScan('ABCD234'), null);
});

test('builds a link that carries the code', () => {
  assert.match(inviteLink('ABCD2345'), /\/join\/ABCD2345$/);
});

test('tells a code-shaped text from anything else', () => {
  assert.equal(looksLikeInviteCode('ABCD2345'), true);
  // Too short, too long, and letters and digits left out for looking alike.
  assert.equal(looksLikeInviteCode('ABCD234'), false);
  assert.equal(looksLikeInviteCode('ABCD23456'), false);
  assert.equal(looksLikeInviteCode('ABCD2O45'), false);
  assert.equal(looksLikeInviteCode('ABCD2I45'), false);
  assert.equal(looksLikeInviteCode('ABCD2145'), false);
  assert.equal(looksLikeInviteCode(''), false);
});

test('the app link opens the join page by the app’s own scheme', () => {
  assert.equal(appInviteLink('ABCD2345'), 'grow2gether://join/ABCD2345');
});
