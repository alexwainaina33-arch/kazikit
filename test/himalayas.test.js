import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeHimalayasJob, normalizeHimalayasJobs } from '../src/lib/himalayas.js';

const now = Date.parse('2026-12-25T00:00:00Z');
const job = (overrides = {}) => ({
  guid: 'role-123',
  title: 'Finance Analyst',
  companyName: 'Example Ltd',
  applicationLink: 'https://himalayas.app/companies/example/jobs/finance-analyst',
  employmentType: 'Full Time',
  minSalary: 30000,
  maxSalary: 50000,
  currency: 'USD',
  salaryPeriod: 'monthly',
  seniority: ['Entry-level'],
  locationRestrictions: ['Kenya', 'Uganda'],
  timezoneRestrictions: [3, 4],
  categories: ['Finance'],
  excerpt: 'Excel and reporting',
  pubDate: Math.floor(now / 1000) - 86400,
  expiryDate: Math.floor(now / 1000) + 86400,
  ...overrides,
});

test('preserves explicit geographic restrictions as structured eligibility evidence', () => {
  const normalized = normalizeHimalayasJob(job({
    locationRestrictions: ['United States only', 'Canada'],
  }), now);
  assert.deepEqual(normalized.locationRestrictions, ['United States only', 'Canada']);
  assert.equal(normalized.location, 'United States only, Canada');
});

test('normalizes Himalayas job fields and keeps source application link', () => {
  const result = normalizeHimalayasJob(job(), now);
  assert.equal(result.id, 'himalayas-role-123');
  assert.equal(result.source, 'Himalayas');
  assert.equal(result.title, 'Finance Analyst');
  assert.equal(result.location, 'Kenya, Uganda');
  assert.equal(result.salary, 'USD 30,000–50,000 monthly');
  assert.equal(result.url, 'https://himalayas.app/companies/example/jobs/finance-analyst');
  assert.deepEqual(result.timezoneRestrictions, [3, 4]);
});

test('worldwide roles are labelled when provider restrictions are empty', () => {
  assert.equal(normalizeHimalayasJob(job({ locationRestrictions: [] }), now).location, 'Worldwide');
});

test('rejects missing identity, missing employer and non-Himalayas application links', () => {
  assert.equal(normalizeHimalayasJob(job({ guid: '' }), now), null);
  assert.equal(normalizeHimalayasJob(job({ companyName: '' }), now), null);
  assert.equal(normalizeHimalayasJob(job({ applicationLink: 'https://evil.example/apply' }), now), null);
  assert.equal(normalizeHimalayasJob(job({ applicationLink: 'javascript:alert(1)' }), now), null);
});

test('does not display missing salary values as zero', () => {
  const result = normalizeHimalayasJob(job({ minSalary: null, maxSalary: null }), now);
  assert.equal(result.salary, '');
});

test('drops expired jobs and safely handles invalid expiry values', () => {
  assert.equal(normalizeHimalayasJob(job({ expiryDate: Math.floor(now / 1000) - 1 }), now), null);
  assert.ok(normalizeHimalayasJob(job({ expiryDate: 'not-a-date' }), now));
});

test('removes HTML markup and script/style content from descriptions', () => {
  const result = normalizeHimalayasJob(job({ excerpt: '<p>Good <b>Excel</b></p><script>alert(1)</script><style>.x{}</style>' }), now);
  assert.equal(result.description, 'Good Excel');
});

test('deduplicates valid jobs and ignores malformed records', () => {
  const results = normalizeHimalayasJobs({ jobs: [job(), job({ title: 'Updated title' }), job({ guid: '' })] }, now);
  assert.equal(results.length, 1);
  assert.equal(results[0].title, 'Updated title');
});
