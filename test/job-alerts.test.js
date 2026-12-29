import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createJobAlert,
  getJobAlertMatches,
  getNewJobAlertMatches,
  getJobAlertStorageKey,
  getJobAlertSeenStorageKey,
} from '../src/lib/job-alerts.js';

const jobs = [
  { id: 'a', title: 'Finance Analyst', company: 'Acme', category: 'Finance', location: 'Kenya', jobType: 'Full-Time', description: 'Excel reporting', tags: ['Excel'] },
  { id: 'b', title: 'Senior Accountant', company: 'Beta', category: 'Accounting', location: 'Worldwide', jobType: 'Contract', description: 'Month end close', tags: [] },
  { id: 'c', title: 'Backend Engineer', company: 'Gamma', category: 'Technology', location: 'US Only', jobType: 'Full-Time', description: 'Node APIs', tags: ['Node'] },
];

test('creates a bounded, normalized alert from current search filters', () => {
  const alert = createJobAlert({ search: '  Excel  ', category: 'Finance', location: 'kenya', type: 'all' }, 1000);
  assert.equal(alert.id, 'alert-1000');
  assert.equal(alert.filters.search, 'Excel');
  assert.equal(alert.filters.category, 'Finance');
  assert.equal(alert.createdAt, new Date(1000).toISOString());
});

test('matches alerts using the same title, category, type and location rules as job search', () => {
  const alert = createJobAlert({ search: 'account', location: 'all', type: 'all' }, 1000);
  assert.deepEqual(getJobAlertMatches(jobs, alert).map(job => job.id), ['b']);
});

test('detects only newly discovered listings that match the saved alert', () => {
  const alert = createJobAlert({ search: '', location: 'kenya', type: 'all' }, 1000);
  assert.deepEqual(getNewJobAlertMatches(jobs, alert, ['a']).map(job => job.id), ['b']);
});

test('returns no matches for malformed alert or jobs input', () => {
  assert.deepEqual(getJobAlertMatches(null, null), []);
  assert.deepEqual(getNewJobAlertMatches(jobs, null, []), []);
});

test('creates per-user storage keys without mixing saved alerts', () => {
  assert.notEqual(getJobAlertStorageKey('user-a'), getJobAlertStorageKey('user-b'));
  assert.notEqual(getJobAlertSeenStorageKey('user-a'), getJobAlertStorageKey('user-a'));
});
