import test from 'node:test';
import assert from 'node:assert/strict';
import { getVacancyEvidence } from '../src/lib/vacancy-evidence.js';

const now = Date.parse('2026-12-25T12:00:00Z');

test('flags provider expiry dates that have passed without declaring vacancy closed', () => {
  const result = getVacancyEvidence({ expiryDate: '2026-12-24T00:00:00Z' }, now);
  assert.equal(result.expiryStatus, 'advertised-expiry-passed');
  assert.equal(result.status, 'recheck-source');
  assert.match(result.explanation, /may have closed/);
});

test('warns when provider expiry is within seven days', () => {
  assert.equal(getVacancyEvidence({ expiryDate: '2026-12-30T00:00:00Z' }, now).expiryStatus, 'advertised-expiry-soon');
});

test('keeps a later expiry as provider evidence rather than an availability guarantee', () => {
  const result = getVacancyEvidence({
    expiryDate: '2027-01-25T00:00:00Z',
    sourceCheckedAt: '2026-12-25T11:00:00Z',
    publishedAt: '2026-12-20T10:00:00Z',
  }, now);
  assert.equal(result.expiryStatus, 'advertised-expiry-upcoming');
  assert.equal(result.sourceCheckedAt, '2026-12-25T11:00:00.000Z');
  assert.match(result.explanation, /do not confirm that the vacancy is still open/);
});

test('handles missing and malformed provider dates conservatively', () => {
  const result = getVacancyEvidence({ expiryDate: 'not-a-date', sourceCheckedAt: 'bad' }, now);
  assert.equal(result.expiryStatus, 'not-supplied');
  assert.equal(result.sourceCheckedAt, null);
  assert.equal(result.daysUntilExpiry, null);
});
