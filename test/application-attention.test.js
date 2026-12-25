import test from 'node:test';
import assert from 'node:assert/strict';
import { getStaleApplications } from '../src/lib/application-attention.js';
import { writeApplicationIntelligence } from '../src/lib/application-intelligence.js';

test('finds applications waiting at least 14 days without a next action or follow-up date', () => {
  const apps = [
    { id: 'oldest', status: 'applied', applied_date: '2026-12-01', notes: 'Waiting' },
    { id: 'recent', status: 'applied', applied_date: '2026-12-20', notes: '' },
    { id: 'planned', status: 'applied', applied_date: '2026-12-01', next_action: 'Email HR', notes: '' },
    { id: 'scheduled', status: 'applied', applied_date: '2026-12-01', notes: writeApplicationIntelligence({ follow_up_date: '2026-12-28' }) },
    { id: 'interview', status: 'interview', applied_date: '2026-12-01', notes: '' },
    { id: 'rejected', status: 'rejected', applied_date: '2026-12-01', notes: '' },
  ];
  const result = getStaleApplications(apps, '2026-12-25');
  assert.deepEqual(result.map(app => [app.id, app.daysWaiting]), [['oldest', 24]]);
});

test('uses exact threshold and ignores invalid dates or invalid thresholds', () => {
  const apps = [
    { id: 'threshold', status: 'applied', applied_date: '2026-12-11', notes: '' },
    { id: 'invalid', status: 'applied', applied_date: '2026-02-30', notes: '' },
    { id: 'future', status: 'applied', applied_date: '2026-12-26', notes: '' },
  ];
  assert.deepEqual(getStaleApplications(apps, '2026-12-25').map(app => app.id), ['threshold']);
  assert.deepEqual(getStaleApplications(apps, 'bad-date'), []);
  assert.deepEqual(getStaleApplications(apps, '2026-12-25', 0), []);
});
