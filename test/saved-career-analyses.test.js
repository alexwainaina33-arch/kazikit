import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeSavedCareerAnalyses } from '../src/lib/saved-career-analyses.js'

test('keeps valid saved reports and normalizes optional fields', () => {
  const reports = normalizeSavedCareerAnalyses([{
    id: 'report-1', role: 'Finance Officer', company: 'Example Ltd',
    jobDescription: 'A vacancy description', createdAt: '2026-12-28',
    fit: { score: 50, requirements: [{ label: 'Excel', matched: true, evidence: ['Excel'] }], matched: [{ label: 'Excel', matched: true, evidence: ['Excel'] }], missing: [], candidateEvidenceCount: 3 },
  }])
  assert.equal(reports.length, 1)
  assert.equal(reports[0].fit.score, 50)
  assert.equal(reports[0].fit.hasRelevantExperience, false)
  assert.equal(reports[0].fit.matched[0].evidence[0], 'Excel')
})

test('drops malformed or structurally incomplete saved reports', () => {
  assert.deepEqual(normalizeSavedCareerAnalyses([
    null, {}, { id: 'bad', fit: {} }, { id: 'bad-score', fit: { score: 150, requirements: [], matched: [], missing: [] } },
  ]), [])
})

test('bounds saved report count and untrusted stored text', () => {
  const many = Array.from({ length: 25 }, (_, index) => ({
    id: String(index), role: 'x'.repeat(500), fit: { score: null, requirements: [], matched: [], missing: [] },
  }))
  const result = normalizeSavedCareerAnalyses(many)
  assert.equal(result.length, 20)
  assert.equal(result[0].role.length, 200)
})
