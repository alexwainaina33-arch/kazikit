import test from 'node:test';
import assert from 'node:assert/strict';
import { clampInterviewMinutes, formatInterviewClock, summarizeTimedInterview } from '../src/lib/timed-interview.js';

test('interview duration is restricted to supported choices with a safe default', () => {
  assert.equal(clampInterviewMinutes(10), 10);
  assert.equal(clampInterviewMinutes('20'), 20);
  assert.equal(clampInterviewMinutes(12), 15);
  assert.equal(clampInterviewMinutes('invalid'), 15);
});

test('clock formatting handles minutes, seconds and invalid values', () => {
  assert.equal(formatInterviewClock(900), '15:00');
  assert.equal(formatInterviewClock(65), '01:05');
  assert.equal(formatInterviewClock(0), '00:00');
  assert.equal(formatInterviewClock(-5), '00:00');
});

test('timed interview summary counts only genuinely attempted answers', () => {
  const summary = summarizeTimedInterview({
    durationSeconds: 900,
    remainingSeconds: 540,
    questionIds: ['one', 'two', 'three'],
    answers: { one: { situation: 'A real example' }, two: { action: '   ' }, three: {} },
  });
  assert.deepEqual(summary, {
    durationSeconds: 900, remainingSeconds: 540, elapsedSeconds: 360,
    attemptedQuestions: 1, totalQuestions: 3, completionPercent: 33, expired: false,
  });
});

test('expired and empty interview summaries remain safe', () => {
  assert.equal(summarizeTimedInterview({ durationSeconds: 600, remainingSeconds: 0 }).expired, true);
  assert.equal(summarizeTimedInterview({ durationSeconds: 0, remainingSeconds: 0 }).expired, false);
  assert.equal(summarizeTimedInterview({ durationSeconds: 600, remainingSeconds: 0, questionIds: ['q'], answers: {} }).completionPercent, 0);
});
