import test from 'node:test';
import assert from 'node:assert/strict';
import { getApplicationJourney } from '../src/lib/application-journey.js';

test('reconstructs stage durations from timestamped status history', () => {
  const journey = getApplicationJourney({
    applied_date: '2026-12-01', status: 'interview',
    activity: [
      { message: 'Status changed from Applied to Interview', at: '2026-12-08T12:00:00.000Z' },
    ],
  }, '2026-12-18T12:00:00.000Z');
  assert.equal(journey.totalDays, 17);
  assert.equal(journey.currentStage, 'interview');
  assert.equal(journey.currentStageDays, 10);
  assert.deepEqual(journey.durations.map(item => [item.stage, item.days]), [['applied', 7], ['interview', 10]]);
  assert.equal(journey.transitions, 1);
});

test('ignores malformed, out-of-order and inconsistent status events', () => {
  const journey = getApplicationJourney({
    applied_date: '2026-12-01', status: 'interview',
    activity: [
      { message: 'Status changed from Applied to Interview', at: 'not-a-date' },
      { message: 'Status changed from Rejected to Offer', at: '2026-12-04T00:00:00Z' },
      { message: 'Status changed from Applied to Interview', at: '2026-11-30T00:00:00Z' },
    ],
  }, '2026-12-10T00:00:00Z');
  assert.equal(journey.transitions, 0);
  assert.equal(journey.currentStageDays, 0);
  assert.equal(journey.hasInferredStage, true);
});

test('supports multiple valid stage transitions and zero-day transitions', () => {
  const journey = getApplicationJourney({
    applied_date: '2026-12-01', status: 'offer',
    activity: [
      { message: 'Status changed from Applied to Interview', at: '2026-12-05T08:00:00Z' },
      { message: 'Status changed from Interview to Offer', at: '2026-12-05T16:00:00Z' },
    ],
  }, '2026-12-09T00:00:00Z');
  assert.deepEqual(journey.durations.map(item => [item.stage, item.days]), [['applied', 4], ['interview', 0], ['offer', 3]]);
});

test('returns null for missing, invalid or future application dates', () => {
  assert.equal(getApplicationJourney(null), null);
  assert.equal(getApplicationJourney({ applied_date: 'bad', status: 'applied' }), null);
  assert.equal(getApplicationJourney({ applied_date: '2027-01-01', status: 'applied' }, '2026-12-25T00:00:00Z'), null);
});
