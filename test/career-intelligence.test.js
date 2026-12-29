import test from 'node:test'
import assert from 'node:assert/strict'
import {
  analyseCareerFit,
  extractJobRequirements,
  generateRuleBasedCoverLetter,
} from '../lib/career-intelligence/cover-letter.js'

const cv = {
  full_name: 'Amina Njeri',
  job_title: 'Accountant',
  summary: 'Accounting professional experienced in bookkeeping and financial reporting.',
  skills: ['Microsoft Excel', 'Xero', 'QuickBooks Online', 'Bank reconciliation'],
  experience: [
    { role: 'Accountant', company: 'Example Traders', duration: '2021–2025', description: 'Prepared management accounts, reconciled bank transactions and maintained ledgers.' },
  ],
  education: [{ degree: 'CPA (Kenya) Part II', school: 'KASNEB', year: '2020' }],
  certifications: [{ title: 'Xero Associate', issuer: 'Xero' }],
}

const job = 'The Accountant will handle accounting, bookkeeping, bank reconciliation, financial reporting, Excel and payroll. Applicants should demonstrate strong communication and compliance skills.'

test('extracts relevant requirements from a job description', () => {
  assert.deepEqual(extractJobRequirements(job), [
    'accounting', 'bookkeeping', 'reconciliation', 'financial reporting',
    'excel', 'payroll', 'communication', 'compliance',
  ])
})

test('compares job requirements against CV evidence without inventing matches', () => {
  const fit = analyseCareerFit(cv, job)
  assert.equal(fit.requirements.length, 8)
  assert.ok(fit.matched.some(item => item.label === 'accounting'))
  assert.ok(fit.matched.some(item => item.label === 'excel'))
  assert.ok(fit.missing.some(item => item.label === 'communication'))
  assert.ok(fit.score > 0 && fit.score < 100)
})

test('generates a tailored letter using only supplied candidate facts', () => {
  const result = generateRuleBasedCoverLetter({
    cv, jobDescription: job, company: 'Equity Bank Kenya', role: 'Accountant', tone: 'professional',
  })
  assert.match(result.letter, /Equity Bank Kenya/)
  assert.match(result.letter, /Accountant/)
  assert.match(result.letter, /Microsoft Excel/)
  assert.match(result.letter, /Example Traders/)
  assert.match(result.letter, /Amina Njeri/)
  assert.equal(result.provider, 'kazikit-rules')
  assert.equal(result.mode, 'rules')
  assert.doesNotMatch(result.letter, /I led a team|increased revenue by 30%/)
})

test('supports each approved tone without changing candidate facts', () => {
  for (const tone of ['professional', 'confident', 'warm', 'concise']) {
    const result = generateRuleBasedCoverLetter({ cv, jobDescription: job, tone })
    assert.ok(result.letter.includes('Amina Njeri'))
  }
})

test('rejects incomplete candidate data rather than fabricating a letter', () => {
  assert.throws(
    () => generateRuleBasedCoverLetter({ cv: { full_name: 'Amina' }, jobDescription: job }),
    /complete CV and job description/i,
  )
})
