import test from 'node:test';
import assert from 'node:assert/strict';
import { findCvSkillMatches } from '../src/lib/job-match.js';

test('matches only skills actually present in job text', () => {
  const job = { title: 'Finance Analyst', category: 'Accounting', tags: ['Excel'], location: 'Worldwide', description: 'Experience with QuickBooks and monthly reporting.' };
  assert.deepEqual(findCvSkillMatches(job, ['Excel', 'QuickBooks', 'Xero', 'Reporting']), ['Excel', 'QuickBooks', 'Reporting']);
});

test('uses whole-term matching to avoid accidental substring matches', () => {
  const job = { title: 'Project Manager', tags: [], description: 'Strong communication and ongoing delivery.' };
  assert.deepEqual(findCvSkillMatches(job, ['Go', 'IT', 'Communication']), ['Communication']);
});

test('short technical terms are matched only in titles, categories or tags', () => {
  const job = { title: 'AI Engineer', category: 'Technology', tags: ['C++', 'ML'], description: 'Must know C++ and AI.' };
  assert.deepEqual(findCvSkillMatches(job, ['AI', 'C++', 'ML', 'QA']), ['AI', 'C++', 'ML']);
});

test('handles empty or malformed CV skills safely', () => {
  const job = { title: 'Developer', tags: [], description: 'JavaScript' };
  assert.deepEqual(findCvSkillMatches(job, null), []);
  assert.deepEqual(findCvSkillMatches(job, [' ', null, 'JavaScript']), ['JavaScript']);
});

test('does not claim a percentage or invent skills when there is no overlap', () => {
  const job = { title: 'Accountant', tags: [], description: 'Payroll and reconciliation' };
  assert.deepEqual(findCvSkillMatches(job, ['Python', 'React']), []);
});
