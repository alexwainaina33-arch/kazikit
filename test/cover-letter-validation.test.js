import test from 'node:test'
import assert from 'node:assert/strict'
import { validateCoverLetterInput } from '../lib/cover-letter-validation.js'

const validInput = {
  jobDescription: 'A'.repeat(100),
  company: 'Example Ltd',
  role: 'Software Developer',
  tone: 'professional',
}

test('accepts a valid cover-letter request', () => {
  assert.equal(validateCoverLetterInput(validInput), null)
})

test('rejects missing, too-short and oversized job descriptions', () => {
  assert.match(validateCoverLetterInput({ ...validInput, jobDescription: '' }), /80 and 12,000/)
  assert.match(validateCoverLetterInput({ ...validInput, jobDescription: 'Too short' }), /80 and 12,000/)
  assert.match(validateCoverLetterInput({ ...validInput, jobDescription: 'A'.repeat(12001) }), /80 and 12,000/)
})

test('measures the trimmed job description rather than surrounding whitespace', () => {
  assert.match(validateCoverLetterInput({ ...validInput, jobDescription: '   ' + 'A'.repeat(79) + '   ' }), /80 and 12,000/)
  assert.match(validateCoverLetterInput({ ...validInput, jobDescription: ' ' + 'A'.repeat(12001) + ' ' }), /80 and 12,000/)
})

test('rejects invalid company, role and tone values', () => {
  assert.match(validateCoverLetterInput({ ...validInput, company: 42 }), /Company name/)
  assert.match(validateCoverLetterInput({ ...validInput, role: 'R'.repeat(161) }), /Role name/)
  assert.match(validateCoverLetterInput({ ...validInput, tone: 'invented' }), /valid writing tone/)
})
