import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeRemoteJob, normalizeRemoteJobs, filterRemoteJobs,
  getJobCategories, getJobTypes, getJobCacheExpiry,
} from '../src/lib/job-board.js';

const sample = (overrides = {}) => ({
  id: 12, jobTitle: 'Finance Analyst', companyName: 'Acme Ltd',
  url: 'https://jobicy.com/jobs/finance-analyst-12',
  jobIndustry: ['Finance', 'Accounting'], jobType: ['Full-Time'],
  jobGeo: 'Anywhere', jobLevel: 'Entry Level',
  salaryMin: 40000, salaryMax: 60000, salaryCurrency: 'USD', salaryPeriod: 'yearly',
  pubDate: '2026-12-20T10:00:00Z',
  jobExcerpt: 'Excel &amp; reporting', jobDescription: '<p>Full description</p>',
  jobLevelSlugs: ['entry-level'], expiryDate: null,
  ...overrides,
});

test('normalizes Jobicy fields and formats only supplied salary information', () => {
  const job = normalizeRemoteJob(sample());
  assert.equal(job.title, 'Finance Analyst');
  assert.equal(job.description, 'Excel & reporting');
  assert.equal(job.jobType, 'Full-Time');
  assert.equal(job.source, 'Jobicy');
  assert.equal(job.salary, 'USD 40,000–60,000 yearly');
  assert.deepEqual(job.tags, ['Finance', 'Accounting', 'entry-level']);
});

test('rejects malformed listings and non-Jobicy links', () => {
  assert.equal(normalizeRemoteJob(null), null);
  assert.equal(normalizeRemoteJob(sample({ id: null })), null);
  assert.equal(normalizeRemoteJob(sample({ jobTitle: '' })), null);
  assert.equal(normalizeRemoteJob(sample({ url: 'javascript:alert(1)' })), null);
  assert.equal(normalizeRemoteJob(sample({ url: 'https://fake.example/jobs/1' })), null);
});

test('deduplicates jobs and sorts newest first', () => {
  const jobs = normalizeRemoteJobs({ jobs: [
    sample({ id: 1, pubDate: '2026-12-18T00:00:00Z' }),
    sample({ id: 2, pubDate: '2026-12-22T00:00:00Z' }),
    sample({ id: 1, jobTitle: 'Duplicate' }),
  ] });
  assert.equal(jobs.length, 2);
  assert.equal(jobs[0].id, '2');
});

test('filters by text, category, employment type and geographic eligibility', () => {
  const jobs = normalizeRemoteJobs({ jobs: [
    sample({ id: 1, jobGeo: 'Anywhere' }),
    sample({ id: 2, jobTitle: 'Frontend Engineer', jobIndustry: ['Software Development'], jobGeo: 'USA only' }),
  ] });
  assert.equal(filterRemoteJobs(jobs, { search: 'excel' }).length, 1);
  assert.equal(filterRemoteJobs(jobs, { category: 'Software Development' }).length, 1);
  assert.equal(filterRemoteJobs(jobs, { type: 'Full-Time'.toLocaleLowerCase() }).length, 2);
  assert.equal(filterRemoteJobs(jobs, { location: 'kenya' }).length, 1);
  assert.equal(filterRemoteJobs(jobs, { location: 'worldwide' }).length, 1);
});

test('category and job type lists are unique and sorted', () => {
  const jobs = normalizeRemoteJobs({ jobs: [sample({ id: 1 }), sample({ id: 2, jobIndustry: ['Accounting'] })] });
  assert.deepEqual(getJobCategories(jobs), ['Accounting', 'Finance']);
  assert.deepEqual(getJobTypes(jobs), ['Full-Time']);
});

test('cache expiry observes one-hour provider refresh window', () => {
  assert.equal(getJobCacheExpiry(1000), 1000 + 60 * 60 * 1000);
});

test('missing employer names are disclosed rather than inventing a company', () => {
  assert.equal(normalizeRemoteJob(sample({ companyName: '' })).company, 'Employer not disclosed');
});
