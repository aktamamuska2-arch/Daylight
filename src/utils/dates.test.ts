import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateEventTimeRange,
  getTimeGreeting,
  getDurationLabel,
  isEventOnDay,
} from './dates';

test('validateEventTimeRange rejects end time before or equal to start time', () => {
  const same = validateEventTimeRange(
    '2026-12-08T09:00:00.000Z',
    '2026-12-08T09:00:00.000Z',
    false
  );
  assert.equal(same.valid, false);

  const inverted = validateEventTimeRange(
    '2026-12-08T10:00:00.000Z',
    '2026-12-08T09:00:00.000Z',
    false
  );
  assert.equal(inverted.valid, false);

  const valid = validateEventTimeRange(
    '2026-12-08T09:00:00.000Z',
    '2026-12-08T11:00:00.000Z',
    false
  );
  assert.equal(valid.valid, true);
});

test('validateEventTimeRange allows same-day all-day events and rejects inverted dates', () => {
  const sameDay = validateEventTimeRange(
    '2026-12-08T00:00:00',
    '2026-12-08T23:59:00',
    true
  );
  assert.equal(sameDay.valid, true);

  const invertedDay = validateEventTimeRange(
    '2026-12-10T00:00:00',
    '2026-12-08T00:00:00',
    true
  );
  assert.equal(invertedDay.valid, false);
});

test('getTimeGreeting chooses morning, afternoon, and evening appropriately', () => {
  assert.equal(getTimeGreeting(new Date('2026-12-08T08:30:00'), 'Alex'), 'Good morning, Alex');
  assert.equal(getTimeGreeting(new Date('2026-12-08T14:15:00'), 'Alex'), 'Good afternoon, Alex');
  assert.equal(getTimeGreeting(new Date('2026-12-08T19:45:00'), ''), 'Good evening');
});

test('getDurationLabel formats minutes and hours cleanly', () => {
  assert.equal(
    getDurationLabel('2026-12-08T09:00:00Z', '2026-12-08T09:30:00Z', false),
    '30m'
  );
  assert.equal(
    getDurationLabel('2026-12-08T09:00:00Z', '2026-12-08T11:30:00Z', false),
    '2h 30m'
  );
  assert.equal(
    getDurationLabel('2026-12-08T09:00:00Z', '2026-12-08T11:00:00Z', false),
    '2h'
  );
});

test('isEventOnDay matches multi-day and single-day events', () => {
  assert.equal(
    isEventOnDay('2026-12-08T09:00:00', '2026-12-08T11:00:00', new Date('2026-12-08T12:00:00')),
    true
  );
  assert.equal(
    isEventOnDay('2026-12-07T09:00:00', '2026-12-09T11:00:00', new Date('2026-12-08T12:00:00')),
    true
  );
  assert.equal(
    isEventOnDay('2026-12-08T09:00:00', '2026-12-08T11:00:00', new Date('2026-12-09T12:00:00')),
    false
  );
});
