import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  formatInviteCode,
  inviteCodeFromScan,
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
