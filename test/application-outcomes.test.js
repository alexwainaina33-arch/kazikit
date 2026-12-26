import test from 'node:test';
import assert from 'node:assert/strict';
import { writeApplicationIntelligence, readApplicationIntelligence } from '../src/lib/application-intelligence.js';
import { APPLICATION_OUTCOMES, getApplicationOutcomeInsights, recordApplicationOutcome } from '../src/lib/application-outcomes.js';

test('records validated employer milestones without overwriting application intelligence', () => {
  const original = writeApplicationIntelligence({
    notes: 'Recruiter asked me to prepare a portfolio.',
    contact_email: 'hr@example.com',
    job_url: 'https://example.com/role',
    activity: [{ message: 'Application created', at: '2026-12-20T09:00:00.000Z' }],
  });
  const updated = recordApplicationOutcome(original, 'interview_scheduled', 'Video interview confirmed for Monday.', '2026-12-25T12:00:00.000Z');
  const details = readApplicationIntelligence(updated);
  assert.equal(details.notes, 'Recruiter asked me to prepare a portfolio.');
  assert.equal(details.contact_email, 'hr@example.com');
  assert.equal(details.job_url, 'https://example.com/role');
  assert.equal(details.activity.at(-1).message, 'Outcome recorded: Interview scheduled — Video interview confirmed for Monday.');
  assert.equal(details.activity.at(-1).at, '2026-12-25T12:00:00.000Z');
});

test('rejects unknown outcomes and overlong notes', () => {
  assert.throws(() => recordApplicationOutcome('', 'made_up'), TypeError);
  assert.throws(() => recordApplicationOutcome('', 'offer_received', 'x'.repeat(501)), RangeError);
  assert.equal(APPLICATION_OUTCOMES.length, 9);
});

test('summarises only explicit recorded outcomes and counts distinct applications', () => {
  const apps = [
    { id: 'a', notes: recordApplicationOutcome('', 'interview_scheduled', '', '2026-12-25T10:00:00.000Z') },
    { id: 'b', notes: recordApplicationOutcome(recordApplicationOutcome('', 'offer_received'), 'offer_accepted') },
    { id: 'c', notes: writeApplicationIntelligence({ activity: [{ message: 'Status changed from Applied to Interview', at: '2026-12-25T10:00:00.000Z' }] }) },
  ];
  const summary = getApplicationOutcomeInsights(apps);
  assert.equal(summary.interview_scheduled, 1);
  assert.equal(summary.offer_received, 1);
  assert.equal(summary.offer_accepted, 1);
  assert.equal(summary.totalEvents, 3);
  assert.equal(summary.applicationsWithOutcomes, 2);
  assert.equal(summary.no_response_closed, 0);
});
