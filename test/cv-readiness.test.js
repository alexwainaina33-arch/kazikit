import test from 'node:test';
import assert from 'node:assert/strict';
import { analyseCvReadiness } from '../src/lib/cv-readiness.js';

test('scores a complete CV and identifies measurable evidence', () => {
  const result = analyseCvReadiness({
    full_name: 'Jane Wanjiku',
    email: 'jane@example.com',
    phone: '+254712345678',
    location: 'Nairobi, Kenya',
    job_title: 'Finance Officer',
    summary: 'Finance professional with experience in reconciliations, reporting and month-end close. Known for accurate records and dependable support.',
    experience: [{ company: 'ABC Ltd', role: 'Accountant', description: 'Prepared monthly reports and reconciled 120 supplier accounts, reducing unresolved items by 25%.' }],
    education: [{ school: 'College', degree: 'Diploma in Accounting' }],
    skills: ['Excel', 'Reconciliation', 'Reporting', 'QuickBooks', 'Budgeting'],
    certifications: [{ title: 'CPA' }],
    achievements: [],
    linkedin: 'https://linkedin.com/in/jane',
    hiddenSections: [],
  });
  assert.equal(result.score, 100);
  assert.equal(result.grade, 'Strong foundation');
  assert.equal(result.checks.find(item => item.id === 'evidence').passed, true);
});

test('flags missing CV essentials without inventing candidate details', () => {
  const result = analyseCvReadiness({});
  assert.equal(result.score, 0);
  assert.ok(result.missing.some(item => item.id === 'name'));
  assert.ok(result.missing.some(item => item.id === 'experience'));
  assert.equal(result.missing[0].points, 15);
});

test('scores the builder blank state as zero even when its empty rows and sections exist', () => {
  const result = analyseCvReadiness({
    full_name: '', job_title: '', email: '', phone: '', location: '',
    summary: '', experience: [{ company: '', role: '', description: '' }],
    education: [{ school: '', degree: '' }], skills: [],
    certifications: [{ title: '' }], achievements: [{ text: '' }],
    hiddenSections: [],
  });
  assert.equal(result.score, 0);
});

test('recognises short professional and technical terms in job descriptions', () => {
  const result = analyseCvReadiness({ skills: ['BI', 'HR', 'UI/UX', 'C#', 'C++'] }, 'BI HR UI/UX C# C++');
  assert.equal(result.keywordMatch, 100);
  assert.deepEqual(result.missingKeywords, []);
});

test('compares target job keywords with CV content separately from readiness score', () => {
  const result = analyseCvReadiness({
    full_name: 'Jane',
    job_title: 'Accountant',
    skills: ['Excel', 'QuickBooks'],
  }, 'Accountant Excel QuickBooks payroll reconciliation');
  assert.equal(result.keywordMatch, 60);
  assert.deepEqual(result.matchedKeywords.sort(), ['accountant', 'excel', 'quickbooks']);
});
