import test from 'node:test';
import assert from 'node:assert/strict';
import { assessInterviewCompetency } from '../src/lib/interview-competency-assessment.js';

test('ownership rubric checks personal responsibility, decisions and follow-through', () => {
  const result = assessInterviewCompetency({
    competencyId: 'ownership',
    answer: {
      task: 'I was responsible for the month-end close.',
      action: 'I reviewed the figures and decided to escalate the variance.',
      result: 'I completed the correction and followed up with the manager.',
    },
  });
  assert.equal(result.score, 100);
  assert.equal(result.guidance.length, 0);
  assert.equal(result.checks.length, 3);
});

test('technical rubric looks for method, tools and validation separately', () => {
  const result = assessInterviewCompetency({
    competencyId: 'technical',
    answer: {
      action: 'I prepared the monthly report using Excel.',
      result: 'The report was delivered on time.',
    },
  });
  assert.equal(result.score, 67);
  assert.deepEqual(result.checks.map(item => item.passed), [true, true, false]);
  assert.equal(result.guidance[0].id, 'validation');
});

test('each competency has a distinct, transparent rubric', () => {
  const ids = ['analysis', 'communication', 'delivery', 'accuracy', 'customer', 'adaptability'];
  const results = ids.map(competencyId => assessInterviewCompetency({ competencyId }));
  assert.equal(new Set(results.map(item => item.checks.map(check => check.id).join(','))).size, ids.length);
  assert.ok(results.every(item => item.score === 0 && item.guidance.length === 3));
});

test('unknown or missing competency safely uses motivation rubric', () => {
  const result = assessInterviewCompetency({ competencyId: 'unknown', answer: { action: 'I plan to learn the role and contribute my skills in the first 90 days.' } });
  assert.equal(result.competencyId, 'motivation');
  assert.equal(result.label, 'Motivation and role fit');
  assert.equal(result.score, 100);
});

test('assessment ignores non-string answer values and explains its limits', () => {
  const result = assessInterviewCompetency({ competencyId: 'analysis', answer: { action: 123, result: null } });
  assert.equal(result.score, 0);
  assert.match(result.note, /does not verify your claims/);
});
