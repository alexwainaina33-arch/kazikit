import test from 'node:test';
import assert from 'node:assert/strict';
import { analyseCvExportStructure } from '../src/lib/cv-ats-intelligence.js';

const completeCv = () => ({
  full_name: 'Jane Wanjiku',
  email: 'jane@example.com',
  phone: '+254712345678',
  linkedin: 'https://linkedin.com/in/jane',
  website: 'jane.example.com',
  summary: 'Finance professional with over eight years of experience supporting financial reporting, reconciliations, budgeting and month-end close across growing organisations. Skilled in maintaining accurate records, supporting audits and improving financial controls.',
  experience: [
    { company: 'ABC Ltd', role: 'Accountant', duration: '2020–2025', description: 'Prepared monthly management reports, reconciled supplier accounts and improved close procedures with documented controls. Coordinated month-end schedules, investigated variances and supported timely financial reporting for management.' },
  ],
  education: [{ school: 'College', degree: 'Diploma in Accounting' }],
  skills: ['Excel', 'QuickBooks', 'Financial reporting', 'Reconciliation'],
  certifications: [{ title: 'CPA' }],
  languages: [{ language: 'English' }],
  achievements: [{ text: 'Improved month-end close process' }],
  referees: [],
  sectionOrder: ['summary', 'experience', 'education', 'skills', 'certifications', 'languages', 'achievements', 'referees'],
  hiddenSections: [],
  photo: null,
});

test('recognises a well-structured CV and scores all document checks', () => {
  const result = analyseCvExportStructure(completeCv());
  assert.equal(result.score, 100);
  assert.equal(result.failed.length, 0);
});

test('flags incomplete work-history structure and weak descriptions', () => {
  const cv = completeCv();
  cv.experience = [
    { company: 'ABC Ltd', role: '', description: 'Did finance work.' },
    { company: '', role: 'Accountant', description: 'Prepared reports.' },
  ];
  const result = analyseCvExportStructure(cv);
  assert.equal(result.checks.find(check => check.id === 'structured-experience').passed, false);
  assert.equal(result.checks.find(check => check.id === 'experience-detail').passed, false);
});

test('flags hidden core sections and malformed professional links', () => {
  const cv = completeCv();
  cv.hiddenSections = ['experience'];
  cv.linkedin = 'not a valid link';
  const result = analyseCvExportStructure(cv);
  assert.equal(result.checks.find(check => check.id === 'essential-sections').passed, false);
  assert.equal(result.checks.find(check => check.id === 'links').passed, false);
  assert.ok(result.warnings.some(warning => warning.includes('Hidden sections')));
});

test('flags invalid or duplicated section ordering', () => {
  const cv = completeCv();
  cv.sectionOrder = ['summary', 'experience', 'experience'];
  const result = analyseCvExportStructure(cv);
  assert.equal(result.checks.find(check => check.id === 'section-order').passed, false);
});

test('does not treat a photo as a failed check but explains the optional text-first alternative', () => {
  const cv = completeCv();
  cv.photo = 'data:image/jpeg;base64,example';
  const result = analyseCvExportStructure(cv);
  assert.equal(result.score, 100);
  assert.ok(result.warnings.some(warning => warning.includes('no-photo version')));
});

test('handles missing and malformed CV data without throwing', () => {
  const result = analyseCvExportStructure({});
  assert.equal(result.score, 0);
  assert.equal(result.checks.length, 8);
  assert.equal(result.checks.find(check => check.id === 'links').passed, false);
});
