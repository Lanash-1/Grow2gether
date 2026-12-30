import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addDays,
  daysBetween,
  formatDate,
  formatDay,
  formatMonth,
  isoWeekday,
  localDateIn,
  localHourIn,
  monthStart,
  msUntilNextDay,
  weekdayName,
  weekStart,
} from './dates.ts';

test('the local date depends on the timezone', () => {
  const instant = new Date('2026-12-30T20:00:00Z');
  assert.equal(localDateIn('UTC', instant), '2026-12-30');
  assert.equal(localDateIn('Asia/Kolkata', instant), '2026-12-31'); // 01:30 next day
  assert.equal(localDateIn('America/Los_Angeles', instant), '2026-12-30');
});

test('the local date is right just before and after midnight', () => {
  assert.equal(localDateIn('Asia/Kolkata', new Date('2026-03-01T18:29:59Z')), '2026-03-01');
  assert.equal(localDateIn('Asia/Kolkata', new Date('2026-03-01T18:30:00Z')), '2026-03-02');
});

test('time until the next day counts down to local midnight', () => {
  // 23:30 in Kolkata.
  assert.equal(msUntilNextDay('Asia/Kolkata', new Date('2026-03-01T18:00:00Z')), 30 * 60_000);
  // Exactly midnight: a full day ahead.
  assert.equal(msUntilNextDay('UTC', new Date('2026-03-01T00:00:00Z')), 86_400_000);
  // One second before midnight never returns less than a second.
  assert.equal(msUntilNextDay('UTC', new Date('2026-03-01T23:59:59.900Z')), 1000);
});

test('adding days crosses months, years and leap days', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(addDays('2026-06-15', 0), '2026-06-15');
});

test('days between two dates', () => {
  assert.equal(daysBetween('2026-12-30', '2027-01-02'), 3);
  assert.equal(daysBetween('2026-12-30', '2026-12-30'), 0);
  assert.equal(daysBetween('2026-12-30', '2026-12-25'), -5);
});

test('ISO weekdays run Monday 1 to Sunday 7', () => {
  assert.equal(isoWeekday('2026-12-28'), 1); // Monday
  assert.equal(isoWeekday('2026-12-30'), 3); // Wednesday
  assert.equal(isoWeekday('2027-01-03'), 7); // Sunday
  assert.equal(weekdayName(1), 'Mon');
  assert.equal(weekdayName(7), 'Sun');
});

test('a week starts on its Monday', () => {
  assert.equal(weekStart('2026-12-28'), '2026-12-28');
  assert.equal(weekStart('2026-12-30'), '2026-12-28');
  assert.equal(weekStart('2027-01-03'), '2026-12-28');
  assert.equal(weekStart('2027-01-04'), '2027-01-04');
});

test('formats a date for display', () => {
  assert.equal(formatDay('2026-12-30'), 'Wed, 30 Dec');
  assert.equal(formatDate('2027-06-30'), '30 Jun 2027');
  assert.equal(formatMonth('2027-06-30'), 'Jun 2027');
});

test('finds the first day of a month, counting months either way', () => {
  assert.equal(monthStart('2026-12-30'), '2026-12-01');
  assert.equal(monthStart('2026-12-30', 1), '2027-01-01');
  assert.equal(monthStart('2027-01-15', -1), '2026-12-01');
  assert.equal(monthStart('2027-01-31', 13), '2028-02-01');
});

test('the local hour depends on the timezone', () => {
  const instant = new Date('2026-12-30T20:00:00Z');
  assert.equal(localHourIn('UTC', instant), 20);
  assert.equal(localHourIn('Asia/Kolkata', instant), 1);
  assert.equal(localHourIn('UTC', new Date('2026-12-30T00:00:00Z')), 0);
});
