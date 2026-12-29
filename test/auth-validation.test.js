import test from 'node:test';
import assert from 'node:assert/strict';
import { AUTH_LIMITS, normalizeEmail, validateEmail, validateSignupInput } from '../src/lib/auth-validation.js';

test('normalizes email addresses without altering passwords', () => {
  assert.equal(normalizeEmail('  Alex@Example.COM  '), 'alex@example.com');
});

test('validates email syntax and maximum length', () => {
  assert.equal(validateEmail('alex@example.com'), null);
  assert.match(validateEmail('not-an-email'), /valid email/);
  assert.match(validateEmail('x'.repeat(250) + '@example.com'), /valid email/);
});

test('validates signup identity and password limits', () => {
  assert.equal(validateSignupInput({ name: ' Alex Wainaina ', email: ' ALEX@example.com ', phone: '+254700000000', password: 'correct-horse' }), null);
  assert.match(validateSignupInput({ email: 'alex@example.com', password: 'correct-horse' }), /full name/);
  assert.match(validateSignupInput({ name: 'Alex', email: 'bad', password: 'correct-horse' }), /valid email/);
  assert.match(validateSignupInput({ name: 'Alex', email: 'alex@example.com', password: 'short' }), /at least 8/);
  assert.match(validateSignupInput({ name: 'x'.repeat(AUTH_LIMITS.maxNameLength + 1), email: 'alex@example.com', password: 'correct-horse' }), /characters or fewer/);
  assert.match(validateSignupInput({ name: 'Alex', email: 'alex@example.com', phone: 'x'.repeat(AUTH_LIMITS.maxPhoneLength + 1), password: 'correct-horse' }), /Phone number/);
  assert.match(validateSignupInput({ name: 'Alex', email: 'alex@example.com', password: 'x'.repeat(AUTH_LIMITS.maxPasswordLength + 1) }), /no more than/);
});
