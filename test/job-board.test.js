import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeJobicyJob, normalizeRemoteOkJob, normalizeRemoteOkJobs,
  combineJobFeeds, filterRemoteJobs, getJobCategories, getJobTypes, getJobCacheExpiry,
  classifyWorkplace, getJobSources, normalizeJobSearchText, scoreJobSearchRelevance,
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

test('classifies work arrangement only when listing wording is explicit', () => {
  assert.equal(classifyWorkplace({ title: 'Remote Finance Analyst' }).status, 'remote');
  assert.equal(classifyWorkplace({ description: 'Hybrid role with office days' }).status, 'hybrid');
  assert.equal(classifyWorkplace({ location: 'On-site in Berlin' }).status, 'on-site');
  assert.equal(classifyWorkplace({ title: 'Finance Analyst', location: 'Europe' }).status, 'unspecified');
  assert.equal(classifyWorkplace({ title: 'Remote role', description: 'Hybrid schedule' }).status, 'mixed');
});

test('filters by provider and explicit work arrangement without dropping unknowns by default', () => {
  const jobs = [
    { id: 'a', title: 'Remote analyst', company: 'A', category: 'Finance', location: 'Worldwide', jobType: 'Full-Time', source: 'Jobicy', description: '', tags: [] },
    { id: 'b', title: 'Hybrid accountant', company: 'B', category: 'Finance', location: 'London', jobType: 'Contract', source: 'Himalayas', description: '', tags: [] },
    { id: 'c', title: 'Analyst', company: 'C', category: 'Finance', location: 'Unknown', jobType: 'Full-Time', source: 'Remote OK', description: '', tags: [] },
  ];
  assert.equal(filterRemoteJobs(jobs).length, 3);
  assert.deepEqual(filterRemoteJobs(jobs, { source: 'Himalayas' }).map(job => job.id), ['b']);
  assert.deepEqual(filterRemoteJobs(jobs, { workplace: 'remote' }).map(job => job.id), ['a']);
  assert.deepEqual(filterRemoteJobs(jobs, { workplace: 'unspecified' }).map(job => job.id), ['c']);
  assert.deepEqual(getJobSources(jobs), ['Himalayas', 'Jobicy', 'Remote OK']);
});

test('normalizes Unicode and punctuation for international search terms', () => {
  assert.equal(normalizeJobSearchText('  Développeur—C++ / FINANCE  '), 'developpeur c finance');
});

test('multi-term search requires every term and ranks stronger field matches higher', () => {
  const titleMatch = { title: 'Finance Analyst', company: 'Acme', tags: [], category: 'Finance', description: 'Excel reporting' };
  const descriptionMatch = { title: 'Analyst', company: 'Acme', tags: [], category: 'Other', description: 'Finance reporting with Excel' };
  const missingTerm = { title: 'Finance Analyst', company: 'Acme', tags: [], category: 'Finance', description: 'Reporting' };
  assert.ok(scoreJobSearchRelevance(titleMatch, 'finance excel') > scoreJobSearchRelevance(descriptionMatch, 'finance excel'));
  assert.equal(scoreJobSearchRelevance(missingTerm, 'finance excel'), 0);
  assert.equal(filterRemoteJobs([titleMatch, descriptionMatch, missingTerm], { search: 'finance excel' }).length, 2);
  assert.equal(filterRemoteJobs([titleMatch], { search: '  FINANCE   excel ' }).length, 1);
});

test('category and job type lists are unique and sorted', () => {
  const jobs = combineJobFeeds({ jobs: [jobicy({ id: 1 }), jobicy({ id: 2, jobIndustry: ['Accounting'] })] }, []);
  assert.deepEqual(getJobCategories(jobs), ['Accounting', 'Finance']);
  assert.deepEqual(getJobTypes(jobs), ['Full-Time']);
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
