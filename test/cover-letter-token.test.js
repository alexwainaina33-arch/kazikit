import test from 'node:test'
import assert from 'node:assert/strict'
import { openCoverLetter, sealCoverLetter } from '../lib/cover-letter-token.js'

const secret = 'test-only-secret-with-sufficient-entropy-123456'
const letter = 'Dear Hiring Manager,\n\nA truthful and targeted letter.'

test('encrypted cover-letter token can be opened by its owner', () => {
  const token = sealCoverLetter(letter, 'user-1', secret, 1000)
  assert.notEqual(token.includes(letter), true)
  assert.equal(openCoverLetter(token, 'user-1', secret, 2000), letter)
})

test('cover-letter token cannot be opened by another account', () => {
  const token = sealCoverLetter(letter, 'user-1', secret, 1000)
  assert.equal(openCoverLetter(token, 'user-2', secret, 2000), null)
})

test('tampered tokens and wrong secrets are rejected', () => {
  const token = sealCoverLetter(letter, 'user-1', secret, 1000)
  const parts = token.split('.')
  parts[2] = (parts[2][0] === 'A' ? 'B' : 'A') + parts[2].slice(1)
  const changed = parts.join('.')
  assert.equal(openCoverLetter(changed, 'user-1', secret, 2000), null)
  assert.equal(openCoverLetter(token, 'user-1', 'different-secret-with-enough-length', 2000), null)
})

test('expired and malformed tokens are rejected', () => {
  const token = sealCoverLetter(letter, 'user-1', secret, 1000)
  assert.equal(openCoverLetter(token, 'user-1', secret, 1000 + 24 * 60 * 60 * 1000), null)
  assert.equal(openCoverLetter('not-a-token', 'user-1', secret, 2000), null)
  assert.equal(openCoverLetter(token, 'user-1', secret, 2000), letter)
})

test('invalid input is rejected when creating a token', () => {
  assert.throws(() => sealCoverLetter('', 'user-1', secret))
  assert.throws(() => sealCoverLetter(letter, 'user-1', 'short'))
})
