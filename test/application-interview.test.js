import test from 'node:test';
import assert from 'node:assert/strict';
import { createApplicationInterviewPrefill } from '../src/lib/application-interview.js';

test('interview handoff carries role and company without inventing a vacancy description', () => {
  const result = createApplicationInterviewPrefill({ role: 'Finance Officer', company: 'Acme Kenya' });
  assert.deepEqual(result, {
    title: 'Finance Officer',
    company: 'Acme Kenya',
    description: '',
    url: '',
    source: 'KaziKit Applications',
  });
});

test('interview handoff carries a real saved job description and link when present', () => {
  const result = createApplicationInterviewPrefill({
    role: 'Accountant', company: 'Example Ltd',
    job_description: 'Prepare monthly accounts and reconciliations.',
    job_url: 'https://example.com/jobs/1',
  });
  assert.equal(result.description, 'Prepare monthly accounts and reconciliations.');
  assert.equal(result.url, 'https://example.com/jobs/1');
});

test('interview handoff rejects missing roles and malformed application values', () => {
  assert.equal(createApplicationInterviewPrefill(null), null);
  assert.equal(createApplicationInterviewPrefill({ company: 'Example Ltd' }), null);
});


test('interview handoff restores original job details stored by the job board', async () => {
  const { writeApplicationIntelligence } = await import('../src/lib/application-intelligence.js');
  const result = createApplicationInterviewPrefill({
    role: 'Accountant', company: 'Example Ltd',
    notes: writeApplicationIntelligence({
      notes: 'Applied from the job board',
      job_description: 'Prepare monthly accounts and reconciliations.',
      job_url: 'https://jobicy.com/jobs/123',
      job_source: 'Jobicy',
    }),
  });
  assert.equal(result.description, 'Prepare monthly accounts and reconciliations.');
  assert.equal(result.url, 'https://jobicy.com/jobs/123');
  assert.equal(result.source, 'Jobicy');
});


test('application interview handoff includes the originating application reference', () => {
  const result = createApplicationInterviewPrefill({ id: 'app_123', role: 'Accountant', company: 'Example Ltd' });
  assert.equal(result.applicationId, 'app_123');
});
