import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeRemoteJob, normalizeRemoteJobs, filterRemoteJobs,
  getJobCategories, getJobTypes, getJobCacheExpiry,
} from '../src/lib/job-board.js';

const sample = (overrides = {}) => ({
  id: 12, title: 'Finance Analyst', company_name: 'Acme Ltd',
  url: 'https://remotive.com/remote-jobs/finance/finance-analyst-12',
  category: 'Finance / Legal', job_type: 'full_time',
  candidate_required_location: 'Worldwide', salary: '$40k',
  publication_date: '2026-12-20T10:00:00Z',
  description: '<p>Excel &amp; reporting</p>', tags: ['Excel', 'Reporting'],
  ...overrides,
});

test('normalizes valid listings and safely converts display text', () => {
  const job = normalizeRemoteJob(sample());
  assert.equal(job.title, 'Finance Analyst');
  assert.equal(job.description, 'Excel & reporting');
  assert.equal(job.jobType, 'full time');
  assert.equal(job.source, 'Remotive');
});

test('rejects malformed listings and non-Remotive links', () => {
  assert.equal(normalizeRemoteJob(null), null);
  assert.equal(normalizeRemoteJob(sample({ id: null })), null);
  assert.equal(normalizeRemoteJob(sample({ title: '' })), null);
  assert.equal(normalizeRemoteJob(sample({ url: 'javascript:alert(1)' })), null);
  assert.equal(normalizeRemoteJob(sample({ url: 'https://fake.example/jobs/1' })), null);
});

test('deduplicates jobs and sorts newest first', () => {
  const jobs = normalizeRemoteJobs({ jobs: [
    sample({ id: 1, publication_date: '2026-12-18T00:00:00Z' }),
    sample({ id: 2, publication_date: '2026-12-22T00:00:00Z' }),
    sample({ id: 1, title: 'Duplicate' }),
  ] });
  assert.equal(jobs.length, 2);
  assert.equal(jobs[0].id, '2');
});

test('filters by text, category, type and location eligibility', () => {
  const jobs = normalizeRemoteJobs({ jobs: [
    sample({ id: 1, candidate_required_location: 'Worldwide' }),
    sample({ id: 2, title: 'Frontend Engineer', category: 'Software Development', candidate_required_location: 'United States only' }),
  ] });
  assert.equal(filterRemoteJobs(jobs, { search: 'excel' }).length, 1);
  assert.equal(filterRemoteJobs(jobs, { category: 'Software Development' }).length, 1);
  assert.equal(filterRemoteJobs(jobs, { type: 'full time' }).length, 2);
  assert.equal(filterRemoteJobs(jobs, { location: 'kenya' }).length, 1);
  assert.equal(filterRemoteJobs(jobs, { location: 'worldwide' }).length, 1);
});

test('category and job type lists are unique and sorted', () => {
  const jobs = normalizeRemoteJobs({ jobs: [sample({ id: 1 }), sample({ id: 2, category: 'Accounting' })] });
  assert.deepEqual(getJobCategories(jobs), ['Accounting', 'Finance / Legal']);
  assert.deepEqual(getJobTypes(jobs), ['full time']);
});

test('cache expiry observes six-hour refresh window', () => {
  assert.equal(getJobCacheExpiry(1000), 1000 + 6 * 60 * 60 * 1000);
});
