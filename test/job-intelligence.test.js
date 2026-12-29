import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyJobEligibility, checkJobCountryEligibility, getJobFreshness, scoreJobListing } from '../src/lib/job-intelligence.js';

const now = Date.parse('2026-12-25T12:00:00Z');

test('recognises explicit worldwide language without promising eligibility', () => {
  const result = classifyJobEligibility({ location: 'Worldwide / work from anywhere' });
  assert.equal(result.status, 'worldwide');
  assert.match(result.detail, /Confirm any country exclusions/);
});

test('surfaces geographic restrictions supplied by the source', () => {
  const result = classifyJobEligibility({ location: 'Remote', locationRestrictions: ['United States only', 'Canada'] });
  assert.equal(result.status, 'restricted');
  assert.match(result.detail, /United States only/);
});

test('does not infer global eligibility from missing location data', () => {
  assert.equal(classifyJobEligibility({ location: 'Location not specified' }).status, 'unclear');
  assert.equal(classifyJobEligibility({ location: 'London, UK' }).status, 'location-specific');
});

test('explicit country exclusions override broad remote or worldwide labels', () => {
  const result = classifyJobEligibility({
    location: 'Worldwide remote',
    locationRestrictions: ['United States only'],
  });
  assert.equal(result.status, 'restricted');
  assert.match(result.detail, /United States only/);
});

test('classifies listing freshness with deterministic boundaries', () => {
  assert.deepEqual(getJobFreshness({ publishedAt: new Date(now - 2 * 86400000).toISOString() }, now), {
    status: 'fresh', label: 'Posted recently', ageDays: 2,
  });
  assert.equal(getJobFreshness({ publishedAt: new Date(now - 20 * 86400000).toISOString() }, now).status, 'aging');
  assert.equal(getJobFreshness({}, now).status, 'unknown');
});

test('scores listing information transparently and keeps it separate from suitability', () => {
  const result = scoreJobListing({
    title: 'Product Designer',
    company: 'Example Studio',
    description: 'A'.repeat(300),
    url: 'https://jobs.example.com/role',
    salary: 'USD 80,000 yearly',
    publishedAt: new Date(now - 86400000).toISOString(),
    location: 'Worldwide',
  }, now);
  assert.equal(result.score, 100);
  assert.equal(result.band, 'High information');
  assert.match(result.explanation, /not an employer verification/);
  assert.ok(result.completeness.includes('Salary information supplied'));
});

test('incomplete and stale listings receive lower information scores', () => {
  const result = scoreJobListing({ title: 'Analyst', company: 'Employer not disclosed', location: 'Unknown' }, now - 0);
  assert.equal(result.score, 15);
  assert.equal(result.band, 'Limited information');
});


test('checks explicit country eligibility without treating broad regions as countries', () => {
  const allowed = { location: 'Remote', locationRestrictions: ['United States only', 'Canada'] };
  assert.equal(checkJobCountryEligibility(allowed, 'Canada').status, 'listed');
  assert.equal(checkJobCountryEligibility(allowed, 'US').status, 'listed');
  assert.equal(checkJobCountryEligibility(allowed, 'Kenya').status, 'restricted');
  assert.equal(checkJobCountryEligibility({ location: 'EMEA remote', locationRestrictions: ['EMEA'] }, 'Kenya').status, 'unclear');
});

test('detects explicit country-only wording in the location field', () => {
  const usOnly = { location: 'US Only' };
  assert.equal(checkJobCountryEligibility(usOnly, 'Kenya').status, 'restricted');
  assert.equal(checkJobCountryEligibility(usOnly, 'United States').status, 'listed');
  assert.equal(checkJobCountryEligibility({ location: 'Remote - Canada only' }, 'Kenya').status, 'restricted');
});

test('worldwide and incomplete listings retain cautious country outcomes', () => {
  assert.equal(checkJobCountryEligibility({ location: 'Worldwide' }, 'Kenya').status, 'worldwide');
  assert.equal(checkJobCountryEligibility({ location: 'Location not specified' }, 'Kenya').status, 'unclear');
  assert.equal(checkJobCountryEligibility({ location: 'London, United Kingdom' }, 'Kenya').status, 'unclear');
  assert.equal(checkJobCountryEligibility({ location: 'London, UK' }, 'United Kingdom').status, 'listed');
  assert.equal(checkJobCountryEligibility({}, '').status, 'not-checked');
});
