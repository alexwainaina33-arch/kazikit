import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeJobSafety } from '../src/lib/job-safety.js';

test('flags explicit requests for recruitment, interview or application payments', () => {
  for (const description of [
    'Pay a registration fee to secure your interview.',
    'Applicants must send an M-Pesa deposit before applying.',
    'A processing fee is required for shortlisted candidates.',
    'Pay the training fee before starting this job.',
  ]) {
    assert.equal(analyzeJobSafety({ description })[0]?.code, 'upfront-payment');
  }
});

test('flags requests for passwords, PINs and one-time codes', () => {
  assert.equal(analyzeJobSafety({ description: 'Send your OTP to the recruiter to verify your account.' })[0]?.code, 'credential-request');
  assert.equal(analyzeJobSafety({ description: 'Provide your password before the interview.' })[0]?.code, 'credential-request');
});

test('does not flag explicit statements that no recruitment payment is required', () => {
  for (const description of [
    'No application fee is required.',
    'There is no registration fee to apply.',
    'Never pay a deposit to secure an interview.',
    'Fees are not required from applicants.',
  ]) {
    assert.deepEqual(analyzeJobSafety({ description }), []);
  }
});

test('returns no warning for ordinary job descriptions and safely handles empty input', () => {
  assert.deepEqual(analyzeJobSafety({ title: 'Accountant', description: 'Prepare reports and reconcile accounts.' }), []);
  assert.deepEqual(analyzeJobSafety(null), []);
});
