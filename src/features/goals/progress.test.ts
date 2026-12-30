import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  deadlineLabel,
  formatNumber,
  formatValue,
  goalFraction,
  goalProgressLabel,
  type GoalStanding,
} from './progress.ts';

const numeric = (start: number, target: number, current: number, unit: string | null = 'km'): GoalStanding => ({
  kind: 'numeric',
  start_value: start,
  target_value: target,
  current_value: current,
  unit,
});

const checklist: GoalStanding = {
  kind: 'milestones',
  start_value: null,
  target_value: null,
  current_value: null,
  unit: null,
};

const marks = (...done: boolean[]) =>
  done.map((value) => ({ completed_at: value ? '2026-12-30T10:00:00Z' : null }));

test('numbers lose trailing zeros and gain thousands separators', () => {
  assert.equal(formatNumber(8), '8');
  assert.equal(formatNumber(2.5), '2.5');
  assert.equal(formatNumber(0.126), '0.13');
  assert.equal(formatNumber(12500), '12,500');
  assert.equal(formatNumber(1234567.5), '1,234,567.5');
  assert.equal(formatNumber(-1500), '-1,500');
  assert.equal(formatValue(42.5, 'km'), '42.5 km');
  assert.equal(formatValue(42.5, null), '42.5');
});

test('a number counts from its start toward its target', () => {
  assert.equal(goalFraction(numeric(0, 100, 0), []), 0);
  assert.equal(goalFraction(numeric(0, 100, 42.5), []), 0.425);
  assert.equal(goalFraction(numeric(0, 100, 100), []), 1);
  // Past the target, or behind the start, stays within the bar.
  assert.equal(goalFraction(numeric(0, 100, 130), []), 1);
  assert.equal(goalFraction(numeric(20, 100, 10), []), 0);
  assert.equal(goalFraction(numeric(20, 100, 60), []), 0.5);
});

test('a number can count down', () => {
  assert.equal(goalFraction(numeric(80, 72, 80, 'kg'), []), 0);
  assert.equal(goalFraction(numeric(80, 72, 76, 'kg'), []), 0.5);
  assert.equal(goalFraction(numeric(80, 72, 71, 'kg'), []), 1);
  assert.equal(goalFraction(numeric(80, 72, 83, 'kg'), []), 0);
});

test('a checklist counts the milestones done', () => {
  assert.equal(goalFraction(checklist, []), 0);
  assert.equal(goalFraction(checklist, marks(false, false)), 0);
  assert.equal(goalFraction(checklist, marks(true, false, true, false)), 0.5);
  assert.equal(goalFraction(checklist, marks(true, true)), 1);
});

test('progress is put into words', () => {
  assert.equal(goalProgressLabel(numeric(0, 100, 42.5), []), '42.5 of 100 km');
  assert.equal(goalProgressLabel(numeric(0, 50000, 12500, null), []), '12,500 of 50,000');
  assert.equal(goalProgressLabel(numeric(80, 72, 75, 'kg'), []), '75 kg, aiming for 72');
  assert.equal(goalProgressLabel(numeric(20, 100, 60), []), '60 km, aiming for 100');
  assert.equal(goalProgressLabel(checklist, marks(true, false, false)), '1 of 3 milestones');
  assert.equal(goalProgressLabel(checklist, marks(false)), '0 of 1 milestone');
});

test('a deadline is counted in days when it is near', () => {
  const today = '2026-12-30';
  assert.equal(deadlineLabel(null, today), null);
  assert.equal(deadlineLabel('2027-06-30', today), 'Due 30 Jun 2027');
  assert.equal(deadlineLabel('2027-02-28', today), '60 days left');
  assert.equal(deadlineLabel('2027-01-11', today), '12 days left');
  assert.equal(deadlineLabel('2026-12-31', today), 'Due tomorrow');
  assert.equal(deadlineLabel('2026-12-30', today), 'Due today');
  assert.equal(deadlineLabel('2026-12-29', today), '1 day overdue');
  assert.equal(deadlineLabel('2026-12-20', today), '10 days overdue');
});
