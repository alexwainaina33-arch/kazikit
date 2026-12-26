import test from 'node:test';
import assert from 'node:assert/strict';
import { analyseCvAtsContent } from '../src/lib/cv-ats-content.js';

const goodCv = () => ({
  template: 'modern',
  summary: 'Finance professional with experience in reporting and reconciliations.',
  experience: [
    { company: 'North Ltd', role: 'Senior Accountant', duration: '2022–2025', description: 'Managed monthly reporting and reconciliations, reducing unresolved balances by 25% through documented review controls each month.' },
    { company: 'South Ltd', role: 'Accountant', duration: '2019–2022', description: 'Prepared supplier reconciliations and processed 1,200 monthly transactions while maintaining accurate supporting records for the monthly close process.' },
  ],
  skills: ['Excel', 'QuickBooks', 'Reconciliation'],
});

test('scores clear, action-led, measurable and chronological CV content', () => {
  const result = analyseCvAtsContent(goodCv());
  assert.equal(result.score, 100);
  assert.equal(result.failed.length, 0);
});

test('flags work history that is not reverse chronological', () => {
  const cv = goodCv();
  cv.experience.reverse();
  const result = analyseCvAtsContent(cv);
  assert.equal(result.checks.find(check => check.id === 'reverse-chronology').passed, false);
});

test('flags passive or non-action-led role descriptions', () => {
  const cv = goodCv();
  cv.experience[0].description = 'Responsible for monthly reports and account reconciliations across the finance department.';
  const result = analyseCvAtsContent(cv);
  assert.equal(result.checks.find(check => check.id === 'action-led-evidence').passed, false);
});

test('flags missing measurable evidence without inventing metrics', () => {
  const cv = goodCv();
  cv.experience = cv.experience.map(item => ({ ...item, description: 'Prepared monthly financial reports and reconciled supplier accounts for management review.' }));
  const result = analyseCvAtsContent(cv);
  assert.equal(result.checks.find(check => check.id === 'measurable-evidence').passed, false);
});

test('flags first-person wording, overly long descriptions and duplicate skills', () => {
  const cv = goodCv();
  cv.summary = 'I am a finance professional and I enjoy my work.';
  cv.experience[0].description = 'I managed reporting and reconciliations, reducing unresolved balances by 25% through documented review controls.';
  cv.experience[1].description = 'Prepared supplier reconciliations and processed 1,200 monthly transactions while maintaining accurate supporting records. '.repeat(10);
  cv.skills = ['Excel', 'excel', 'QuickBooks'];
  const result = analyseCvAtsContent(cv);
  assert.equal(result.checks.find(check => check.id === 'first-person').passed, false);
  assert.equal(result.checks.find(check => check.id === 'description-length').passed, false);
  assert.equal(result.checks.find(check => check.id === 'duplicate-skills').passed, false);
  assert.deepEqual(result.duplicateSkills, ['excel']);
});

test('warns about decorative templates, photos and unclear dates', () => {
  const cv = goodCv();
  cv.template = 'executive';
  cv.photo = 'data:image/jpeg;base64,example';
  cv.experience[0].duration = 'Recent';
  const result = analyseCvAtsContent(cv);
  assert.equal(result.checks.find(check => check.id === 'simple-template').passed, false);
  assert.equal(result.datedRoleCount, 1);
  assert.ok(result.warnings.some(warning => warning.includes('dates')));
  assert.ok(result.warnings.some(warning => warning.includes('photo')));
});

test('handles an empty CV without throwing', () => {
  const result = analyseCvAtsContent({});
  assert.equal(result.score, 0);
  assert.equal(result.checks.length, 7);
});
