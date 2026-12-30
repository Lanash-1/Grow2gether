import assert from 'node:assert/strict';
import { test } from 'node:test';

import { byDay, describeXp, type XpEntry } from './history.ts';

let next = 0;
const entry = (kind: string, amount: number, local_date: string, time: string): XpEntry => ({
  id: `x${++next}`,
  kind,
  amount,
  label: null,
  local_date,
  created_at: `${local_date}T${time}:00Z`,
});

test('each kind of XP says what it was for', () => {
  assert.equal(describeXp('checkin'), 'Check-in');
  assert.equal(describeXp('nudge_assist'), 'Your nudge did the trick');
  assert.equal(describeXp('something_new'), 'XP earned');
});

test('the ledger is gathered into days, latest first, each with its total', () => {
  const days = byDay([
    entry('checkin', 10, '2026-12-29', '07:00'),
    entry('checkin', 10, '2026-12-30', '06:00'),
    entry('day_complete', 15, '2026-12-30', '06:01'),
    // Recorded on the 30th for the day before.
    { ...entry('checkin', 10, '2026-12-29', '08:00'), created_at: '2026-12-30T09:00:00Z' },
  ]);
  assert.deepEqual(
    days.map((day) => `${day.date} +${day.total}: ${day.entries.map((e) => e.kind).join(', ')}`),
    ['2026-12-30 +25: day_complete, checkin', '2026-12-29 +20: checkin, checkin'],
  );
  assert.equal(days[1].entries[0].created_at, '2026-12-30T09:00:00Z');
  assert.deepEqual(byDay([]), []);
});
