import assert from 'node:assert/strict';
import { test } from 'node:test';

import { clockTime, parseTime } from './times.ts';

test('times of day are read leniently and written as HH:MM', () => {
  assert.equal(parseTime('7:05'), '07:05');
  assert.equal(parseTime(' 07.05 '), '07:05');
  assert.equal(parseTime('23:59'), '23:59');
  assert.equal(parseTime('0:00'), '00:00');
});

test('anything that is not a time of day is refused', () => {
  for (const text of ['', '7', '7:5', '24:00', '12:60', 'noon', '7:05pm', '-1:00']) {
    assert.equal(parseTime(text), null, text);
  }
});

test('stored times lose their seconds', () => {
  assert.equal(clockTime('22:30:00'), '22:30');
  assert.equal(clockTime('07:00'), '07:00');
});
