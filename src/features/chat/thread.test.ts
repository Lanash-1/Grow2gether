import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dayLabel, threadRows, type ThreadMessage } from './thread.ts';

const TZ = 'Asia/Kolkata'; // UTC+5:30

let next = 0;
/** A message from `sender` at a UTC time. */
function at(sender: string, utc: string): ThreadMessage {
  return { id: `m${++next}`, sender_id: sender, created_at: `${utc}Z` };
}

/** The rows in short: day headings as their label, messages as sender, flags and time. */
function outline(messages: ThreadMessage[], today = '2027-01-05'): string[] {
  return threadRows(messages, 'me', TZ, today).map((row) =>
    row.type === 'day'
      ? row.label
      : `${row.mine ? 'me' : row.message.sender_id} ${row.opens ? '[' : ''}${row.time}${row.closes ? ']' : ''}`,
  );
}

test('a day is named relative to today, with its year once that differs', () => {
  assert.equal(dayLabel('2027-01-05', '2027-01-05'), 'Today');
  assert.equal(dayLabel('2027-01-04', '2027-01-05'), 'Yesterday');
  assert.equal(dayLabel('2027-01-03', '2027-01-05'), 'Sun, 3 Jan');
  assert.equal(dayLabel('2026-12-31', '2027-01-05'), '31 Dec 2026');
  assert.equal(dayLabel('2026-12-31', '2027-01-01'), 'Yesterday');
});

test('an empty chat has no rows', () => {
  assert.deepEqual(threadRows([], 'me', TZ, '2027-01-05'), []);
});

test('messages sent close together by one person form a run', () => {
  assert.deepEqual(
    outline([
      at('ana', '2027-01-05T04:00:00'),
      at('ana', '2027-01-05T04:03:00'),
      at('ana', '2027-01-05T04:08:00'),
      at('ana', '2027-01-05T04:20:00'),
    ]),
    ['Today', 'ana [09:30', 'ana 09:33', 'ana 09:38]', 'ana [09:50]'],
  );
});

test('another person speaking ends the run', () => {
  assert.deepEqual(
    outline([
      at('ana', '2027-01-05T04:00:00'),
      at('me', '2027-01-05T04:01:00'),
      at('me', '2027-01-05T04:02:00'),
      at('ana', '2027-01-05T04:03:00'),
    ]),
    ['Today', 'ana [09:30]', 'me [09:31', 'me 09:32]', 'ana [09:33]'],
  );
});

test('days are split where the date changes for the reader, not in UTC', () => {
  assert.deepEqual(
    outline([
      // 23:58 and 00:01 in Kolkata: two days, though minutes apart and the same UTC day.
      at('ana', '2027-01-03T18:28:00'),
      at('ana', '2027-01-03T18:31:00'),
      at('ben', '2027-01-04T19:00:00'),
    ]),
    ['Sun, 3 Jan', 'ana [23:58]', 'Yesterday', 'ana [00:01]', 'Today', 'ben [00:30]'],
  );
});
