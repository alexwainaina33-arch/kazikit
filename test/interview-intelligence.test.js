import test from 'node:test'
import assert from 'node:assert/strict'
import { analyseInterviewTarget, buildAnswerFramework, scorePracticeAnswer } from '../lib/career-intelligence/interview.js'

const cv = {
  full_name: 'Sam Candidate',
  skills: ['Excel', 'Financial reporting', 'Communication'],
  experience: [{ role: 'Accountant', company: 'North Ltd', description: 'Prepared monthly reports and reconciled bank accounts.' }],
  certifications: [{ title: 'Xero Associate', issuer: 'Xero' }],
  education: [{ degree: 'CPA', school: 'KASNEB' }],
}

test('creates job-focused questions and labels evidence gaps honestly', () => {
  const result = analyseInterviewTarget({ cv, role: 'Finance Officer', company: 'Example Ltd', jobDescription: 'Manage accounting, financial reporting, reconciliations and team communication.' })
  assert.ok(result.questions.length >= 8)
  assert.equal(new Set(result.questions.map(item => item.id)).size, result.questions.length)
  assert.ok(result.questions.some(item => item.type === 'Scenario'))
  assert.ok(result.competencies.some(item => item.id === 'accuracy' && item.supported))
  assert.ok(result.questions.some(item => item.id.startsWith('communication-')))
  assert.equal(result.candidate, 'Sam Candidate')
})

test('normalizes multi-space role and organisation input', () => {
  const result = analyseInterviewTarget({
    cv,
    role: 'Finance   Officer',
    company: 'Example   Ltd',
    jobDescription: 'Manage accounting, financial reporting and reconciliations.',
  })
  assert.equal(result.role, 'Finance Officer')
  assert.equal(result.company, 'Example Ltd')
})

test('does not fabricate CV evidence when no experience is provided', () => {
  const result = analyseInterviewTarget({ cv: { full_name: 'New Candidate' }, jobDescription: 'Project management and customer service' })
  assert.equal(result.evidenceCount, 0)
  assert.ok(result.competencies.every(item => !item.supported))
  assert.ok(result.questions.some(item => item.evidenceGap))
})

test('builds a complete STAR-L framework with traceable evidence suggestions', () => {
  const framework = buildAnswerFramework({ question: 'Tell me about a challenge', evidence: [{ text: 'Accountant at North Ltd' }], cv })
  assert.deepEqual(framework.sections.map(item => item.key), ['situation', 'task', 'action', 'result', 'learning'])
  assert.equal(framework.suggestedEvidence[0], 'Accountant at North Ltd')
})

test('scores answer completeness without claiming to assess truth or quality', () => {
  const result = scorePracticeAnswer({ situation: 'A month-end deadline was approaching.', task: 'I owned the reconciliations.', action: 'I checked the ledger, traced differences and coordinated corrections with the team.', result: 'The accounts were reconciled before reporting.', learning: 'I now flag unusual items earlier.' })
  assert.equal(result.score, 100)
  assert.equal(result.checks.length, 5)
})
