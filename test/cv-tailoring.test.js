import test from 'node:test';
import assert from 'node:assert/strict';
import { analyseCvTailoring } from '../src/lib/cv-tailoring.js';

const cv = () => ({
  job_title: 'Finance Officer',
  summary: 'Finance professional experienced in reporting and reconciliations.',
  skills: ['Excel', 'QuickBooks', 'Payroll'],
  experience: [{ role: 'Accountant', description: 'Prepared monthly payroll reports and reconciled supplier accounts using Excel.' }],
});

test('extracts required and preferred job requirements and checks CV evidence', () => {
  const result = analyseCvTailoring(cv(), 'Required: proficiency in Excel and payroll reporting. Preferred: experience with Python automation.');
  assert.equal(result.requirements.length, 2);
  assert.equal(result.requirements[0].priority, 'Required');
  assert.equal(result.requirements[0].status, 'matched');
  assert.equal(result.requirements[1].priority, 'Preferred');
  assert.equal(result.requirements[1].status, 'missing');
  assert.equal(result.requiredMissing, 0);
  assert.equal(result.matchedCount, 1);
});

test('does not invent or add missing qualifications to a CV', () => {
  const result = analyseCvTailoring({}, 'Candidates must have a degree in engineering.');
  assert.equal(result.requirements.length, 1);
  assert.equal(result.requirements[0].status, 'missing');
  assert.equal(result.requiredMissing, 1);
  assert.deepEqual(result.requirements[0].matchedTerms, []);
});

test('ignores generic job text without requirement cues and handles empty input', () => {
  assert.equal(analyseCvTailoring(cv(), 'We are a growing company with a dynamic team.').requirements.length, 0);
  assert.deepEqual(analyseCvTailoring({}, '').requirements, []);
});

test('deduplicates repeated requirement sentences', () => {
  const result = analyseCvTailoring(cv(), 'Required: proficiency in Excel and payroll reporting. Required: proficiency in Excel and payroll reporting.');
  assert.equal(result.requirements.length, 1);
});
