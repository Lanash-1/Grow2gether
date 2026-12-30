import assert from 'node:assert/strict';
import { test } from 'node:test';

import { timeAgo } from './time-ago.ts';

const now = new Date('2026-12-30T12:00:00Z');
const ago = (ms: number) => new Date(now.getTime() - ms);
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

test('moments ago', () => {
  assert.equal(timeAgo(ago(0), now), 'just now');
  assert.equal(timeAgo(ago(59_000), now), 'just now');
  // A clock that runs a little ahead of the server must not show negative time.
  assert.equal(timeAgo(ago(-5_000), now), 'just now');
});

test('minutes, hours and days', () => {
  assert.equal(timeAgo(ago(MIN), now), '1 min ago');
  assert.equal(timeAgo(ago(59 * MIN), now), '59 min ago');
  assert.equal(timeAgo(ago(HOUR), now), '1 h ago');
  assert.equal(timeAgo(ago(23 * HOUR + 59 * MIN), now), '23 h ago');
  assert.equal(timeAgo(ago(DAY), now), '1 d ago');
  assert.equal(timeAgo(ago(6 * DAY + 23 * HOUR), now), '6 d ago');
});

test('a date from a week on, with the year when it differs', () => {
  assert.equal(timeAgo(ago(7 * DAY), now), '23 Dec');
  assert.equal(timeAgo('2026-01-05T08:00:00Z', now), '5 Jan');
  assert.equal(timeAgo('2025-12-31T08:00:00Z', now), '31 Dec 2025');
});

test('the date is the one in the given timezone', () => {
  // 20:00 UTC on the 1st is already the 2nd in Kolkata.
  assert.equal(timeAgo('2026-12-01T20:00:00Z', now, 'UTC'), '1 Dec');
  assert.equal(timeAgo('2026-12-01T20:00:00Z', now, 'Asia/Kolkata'), '2 Dec');
});

test('accepts timestamps as text', () => {
  assert.equal(timeAgo('2026-12-30T11:30:00Z', now), '30 min ago');
});
