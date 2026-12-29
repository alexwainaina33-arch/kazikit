import test from 'node:test';
import assert from 'node:assert/strict';
import { coachInterviewAnswer } from '../src/lib/interview-answer-coach.js';

test('coach recognises specific ownership, action, outcome and reflection signals', () => {
  const result = coachInterviewAnswer({
    question: 'Tell me about a time you improved reporting.',
    answer: {
      situation: 'At month end, reports were delayed because reconciliations were incomplete.',
      task: 'I was responsible for preparing the final management report.',
      action: 'I reviewed the ledger, reconciled bank accounts, investigated variances and coordinated corrections.',
      result: 'I completed the reconciliations before the reporting deadline and reduced unresolved items by 20%.',
      learning: 'I learned to review unusual balances earlier and now use a checklist before month end.',
    },
    evidence: [{ text: 'Accountant — monthly reports and bank reconciliations' }],
  });
  assert.equal(result.score, 100);
  assert.equal(result.suggestions.length, 0);
  assert.match(result.evidenceContext, /genuinely reflects/);
  assert.match(result.note, /not an AI judgement/);
});

test('coach identifies missing ownership, specific actions, outcome evidence and reflection', () => {
  const result = coachInterviewAnswer({
    answer: {
      situation: 'There was a difficult issue at work.',
      task: 'The issue needed to be handled.',
      action: 'The team worked on the issue together.',
      result: 'It was a good experience.',
      learning: 'It was useful.',
    },
  });
  assert.equal(result.score, 20);
  assert.deepEqual(result.suggestions.map(item => item), [
    'Use accurate first-person language to distinguish your contribution from the team’s.',
    'Name the steps, tools, checks or decisions you actually used.',
    'Describe an observable result. Add a real figure only if you can substantiate it.',
    'Explain what changed in your approach or how you would apply the lesson.',
  ]);
});

test('coach does not invent CV evidence or require numerical results', () => {
  const result = coachInterviewAnswer({
    answer: {
      situation: 'A customer was waiting for an urgent response.',
      task: 'I needed to resolve the issue and keep them informed.',
      action: 'I investigated the request, checked the records and explained the next steps.',
      result: 'I resolved the issue and the customer received the correct information.',
      learning: 'I now confirm the details before giving an estimated completion date.',
    },
  });
  assert.equal(result.score, 100);
  assert.match(result.evidenceContext, /No directly matched CV evidence/);
});
