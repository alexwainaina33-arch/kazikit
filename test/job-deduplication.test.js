import test from 'node:test';
import assert from 'node:assert/strict';
import { findCrossSourceDuplicateCandidates } from '../src/lib/job-deduplication.js';

const job = (overrides = {}) => ({
  id: 'a', source: 'Jobicy', title: 'Senior Finance Analyst',
  company: 'Acme Limited', location: 'Worldwide', url: 'https://example.com/a',
  ...overrides,
});

test('flags exact role and employer appearing on different providers without merging', () => {
  const jobs = [
    job({ id: 'jobicy-1', source: 'Jobicy' }),
    job({ id: 'remoteok-1', source: 'Remote OK', title: 'Senior Finance Analyst', company: 'ACME Limited' }),
  ];
  const matches = findCrossSourceDuplicateCandidates(jobs);
  assert.deepEqual(matches.get('jobicy-1').matchingIds, ['remoteok-1']);
  assert.deepEqual(matches.get('remoteok-1').matchingIds, ['jobicy-1']);
  assert.equal(jobs.length, 2);
  assert.equal(matches.get('jobicy-1').confidence, 'candidate');
});

test('does not compare listings from the same provider', () => {
  const matches = findCrossSourceDuplicateCandidates([
    job({ id: 'one', source: 'Jobicy' }),
    job({ id: 'two', source: 'Jobicy' }),
  ]);
  assert.equal(matches.size, 0);
});

test('does not match different employers or different roles', () => {
  const matches = findCrossSourceDuplicateCandidates([
    job({ id: 'one' }),
    job({ id: 'two', source: 'Remote OK', company: 'Other Ltd' }),
    job({ id: 'three', source: 'Himalayas', title: 'Finance Manager' }),
  ]);
  assert.equal(matches.size, 0);
});

test('rejects conflicting specific locations but tolerates unknown location evidence', () => {
  const conflicting = findCrossSourceDuplicateCandidates([
    job({ id: 'one', location: 'Berlin, Germany' }),
    job({ id: 'two', source: 'Remote OK', location: 'Toronto, Canada' }),
  ]);
  assert.equal(conflicting.size, 0);
  const unknown = findCrossSourceDuplicateCandidates([
    job({ id: 'one', location: 'Remote' }),
    job({ id: 'two', source: 'Remote OK', location: 'Berlin, Germany' }),
  ]);
  assert.equal(unknown.size, 2);
});

test('does not guess duplicates when employer identity is missing', () => {
  const matches = findCrossSourceDuplicateCandidates([
    job({ id: 'one', company: 'Employer not disclosed' }),
    job({ id: 'two', source: 'Remote OK', company: 'Employer not disclosed' }),
  ]);
  assert.equal(matches.size, 0);
});

test('normalizes accents and punctuation while requiring exact normalized role and employer', () => {
  const matches = findCrossSourceDuplicateCandidates([
    job({ id: 'one', title: 'Développeur Senior', company: 'Müller & Sons' }),
    job({ id: 'two', source: 'Remote OK', title: 'Developpeur-Senior', company: 'Muller Sons' }),
  ]);
  assert.equal(matches.size, 2);
});
