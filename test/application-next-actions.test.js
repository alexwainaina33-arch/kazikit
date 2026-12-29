import test from 'node:test';
import assert from 'node:assert/strict';
import { getApplicationNextBestActions } from '../src/lib/application-next-actions.js';
import { writeApplicationIntelligence } from '../src/lib/application-intelligence.js';

test('prioritises overdue and due-today follow-ups before lower urgency work', () => {
  const apps = [
    { id: 'future', company: 'Future Co', role: 'Analyst', status: 'applied', next_action: 'Email HR', notes: writeApplicationIntelligence({ follow_up_date: '2026-12-29' }) },
    { id: 'today', company: 'Today Co', role: 'Clerk', status: 'applied', next_action: 'Call recruiter', notes: writeApplicationIntelligence({ follow_up_date: '2026-12-25' }) },
    { id: 'late', company: 'Late Co', role: 'Accountant', status: 'applied', next_action: 'Send email', notes: writeApplicationIntelligence({ follow_up_date: '2026-12-20' }) },
  ];
  const result = getApplicationNextBestActions(apps, '2026-12-25');
  assert.deepEqual(result.map(item => item.id), ['late', 'today', 'future']);
  assert.equal(result[0].type, 'overdue');
  assert.match(result[0].reason, /5 days overdue/);
});

test('suggests interview preparation and stale application follow-up from recorded facts', () => {
  const result = getApplicationNextBestActions([
    { id: 'interview', company: 'A Co', role: 'Engineer', status: 'interview', applied_date: '2026-12-20', notes: '' },
    { id: 'stale', company: 'B Co', role: 'Analyst', status: 'applied', applied_date: '2026-12-01', notes: '' },
  ], '2026-12-25');
  assert.deepEqual(result.map(item => item.type), ['interview_prep', 'stale']);
  assert.match(result[0].reason, /Interview stage/);
  assert.match(result[1].reason, /24 days/);
});

test('does not invent tasks for closed records or records with an existing action', () => {
  const result = getApplicationNextBestActions([
    { id: 'offer', status: 'offer', next_action: '', notes: '' },
    { id: 'active', status: 'applied', next_action: 'Wait for response', notes: '' },
  ], '2026-12-25');
  assert.deepEqual(result, []);
});

test('returns no recommendations for an invalid reference date', () => {
  assert.deepEqual(getApplicationNextBestActions([{ id: 'a', status: 'applied' }], 'not-a-date'), []);
});
