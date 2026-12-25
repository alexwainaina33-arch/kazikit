import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeJobicyJob, normalizeRemoteJobs, normalizeRemoteOkJob, normalizeRemoteOkJobs,
  combineJobFeeds, filterRemoteJobs, getJobCategories, getJobTypes, getJobCacheExpiry,
} from '../src/lib/job-board.js';

const jobicy = (overrides = {}) => ({
  id: 12, jobTitle: 'Finance Analyst', companyName: 'Acme Ltd',
  url: 'https://jobicy.com/jobs/finance-analyst-12',
  jobIndustry: ['Finance', 'Accounting'], jobType: ['Full-Time'],
  jobGeo: 'Anywhere', jobLevel: 'Entry Level',
  salaryMin: 40000, salaryMax: 60000, salaryCurrency: 'USD', salaryPeriod: 'yearly',
  pubDate: '2026-12-20T10:00:00Z', jobExcerpt: 'Excel &amp; reporting',
  jobDescription: '<p>Full description</p>', jobLevelSlugs: ['entry-level'], expiryDate: null,
  ...overrides,
});
const remoteOk = (overrides = {}) => ({
  id: 88, position: 'Backend Engineer', company: 'Example Inc',
  url: 'https://remoteok.com/remote-jobs/backend-engineer-88',
  apply_url: 'https://remoteok.com/remote-jobs/backend-engineer-88',
  location: 'Worldwide', date: '2026-12-22T10:00:00Z',
  description: '<p>Node.js and APIs</p>', tags: ['node.js', 'api'], verified: true,
  ...overrides,
});

test('normalizes Jobicy fields, attribution and supplied salary information', () => {
  const job = normalizeJobicyJob(jobicy());
  assert.equal(job.title, 'Finance Analyst');
  assert.equal(job.description, 'Excel & reporting Full description');
  assert.equal(job.jobType, 'Full-Time');
  assert.equal(job.source, 'Jobicy');
  assert.equal(job.salary, 'USD 40,000–60,000 yearly');
  assert.deepEqual(job.tags, ['Finance', 'Accounting', 'entry-level']);
});

test('normalizes Remote OK listings and preserves provider verification signal', () => {
  const job = normalizeRemoteOkJob(remoteOk());
  assert.equal(job.title, 'Backend Engineer');
  assert.equal(job.description, 'Node.js and APIs');
  assert.equal(job.source, 'Remote OK');
  assert.equal(job.verified, true);
});

test('rejects malformed listings and non-provider URLs', () => {
  assert.equal(normalizeJobicyJob(null), null);
  assert.equal(normalizeJobicyJob(jobicy({ id: null })), null);
  assert.equal(normalizeJobicyJob(jobicy({ jobTitle: '' })), null);
  assert.equal(normalizeJobicyJob(jobicy({ url: 'javascript:alert(1)' })), null);
  assert.equal(normalizeRemoteOkJob(remoteOk({ url: 'https://fake.example/jobs/1' })), null);
  assert.equal(normalizeRemoteOkJob(remoteOk({ company: '' })), null);
});

test('deduplicates within sources and combines sources without ID collisions', () => {
  const jobs = combineJobFeeds(
    { jobs: [jobicy({ id: 1 }), jobicy({ id: 1, jobTitle: 'Duplicate' })] },
    [remoteOk({ id: 1 })],
  );
  assert.equal(jobs.length, 2);
  assert.ok(jobs.some(job => job.id === 'jobicy-1'));
  assert.ok(jobs.some(job => job.id === 'remoteok-1'));
});

test('filters by text, category, employment type and geographic eligibility', () => {
  const jobs = combineJobFeeds(
    { jobs: [jobicy({ id: 1, jobGeo: 'Anywhere' })] },
    [remoteOk({ id: 2, location: 'US Only' })],
  );
  assert.equal(filterRemoteJobs(jobs, { search: 'excel' }).length, 1);
  assert.equal(filterRemoteJobs(jobs, { category: 'Finance' }).length, 1);
  assert.equal(filterRemoteJobs(jobs, { type: 'full-time' }).length, 1);
  assert.equal(filterRemoteJobs(jobs, { location: 'kenya' }).length, 1);
  assert.equal(filterRemoteJobs(jobs, { location: 'worldwide' }).length, 1);
});

test('category and job type lists are unique and sorted', () => {
  const jobs = combineJobFeeds({ jobs: [jobicy({ id: 1 }), jobicy({ id: 2, jobIndustry: ['Accounting'] })] }, []);
  assert.deepEqual(getJobCategories(jobs), ['Accounting', 'Finance', 'Remote roles']);
  assert.deepEqual(getJobTypes(jobs), ['Full-Time', 'Not specified']);
});

test('cache expiry observes one-hour provider refresh window', () => {
  assert.equal(getJobCacheExpiry(1000), 1000 + 60 * 60 * 1000);
});

test('missing Jobicy employer names are disclosed rather than invented', () => {
  assert.equal(normalizeJobicyJob(jobicy({ companyName: '' })).company, 'Employer not disclosed');
});

test('Remote OK legal notice row is ignored as a non-job record', () => {
  assert.deepEqual(normalizeRemoteOkJobs([{ legal: 'Terms of use' }]), []);
});
