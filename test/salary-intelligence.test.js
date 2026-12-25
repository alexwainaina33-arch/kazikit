import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeJobSalary } from '../src/lib/salary-intelligence.js';

test('annualizes monthly salary while retaining the original amount and currency', () => {
  const result = analyzeJobSalary('USD 4,000–5,000 monthly');
  assert.equal(result.status, 'estimated');
  assert.equal(result.original, 'USD 4,000–5,000 monthly');
  assert.equal(result.annualized.min, 48000);
  assert.equal(result.annualized.max, 60000);
  assert.match(result.annualized.label, /USD 48,000–60,000 \/ year estimated/);
  assert.match(result.explanation, /12 paid months/);
});

test('normalizes hourly, daily, weekly and annual periods using explicit assumptions', () => {
  assert.equal(analyzeJobSalary('EUR 25 hourly').annualized.min, 52000);
  assert.equal(analyzeJobSalary('GBP 200 daily').annualized.min, 52000);
  assert.equal(analyzeJobSalary('CAD 1,000 weekly').annualized.min, 52000);
  assert.equal(analyzeJobSalary('USD 80,000 yearly').annualized.min, 80000);
});

test('does not convert currencies or compare different currency amounts', () => {
  const usd = analyzeJobSalary('USD 50,000 yearly');
  const kes = analyzeJobSalary('KES 6,000,000 yearly');
  assert.equal(usd.currency, 'USD');
  assert.equal(kes.currency, 'KES');
  assert.notEqual(usd.annualized.label.split(' ')[0], kes.annualized.label.split(' ')[0]);
});

test('does not invent estimates for missing, malformed or unsupported salary data', () => {
  assert.equal(analyzeJobSalary('').status, 'not-provided');
  assert.equal(analyzeJobSalary('Competitive salary').status, 'unparseable');
  assert.equal(analyzeJobSalary('USD 4,000 fortnightly').status, 'unparseable');
  assert.equal(analyzeJobSalary('USD -100 monthly').status, 'unparseable');
  assert.equal(analyzeJobSalary('USD 5,000–4,000 monthly').status, 'unparseable');
});

test('supports a single advertised amount and clearly marks the annual figure as estimated', () => {
  const result = analyzeJobSalary('USD 75,000 annual');
  assert.equal(result.annualized.min, 75000);
  assert.equal(result.annualized.max, 75000);
  assert.match(result.annualized.label, /estimated/);
  assert.match(result.explanation, /not a guaranteed total compensation/);
});
