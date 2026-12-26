import test from 'node:test'
import assert from 'node:assert/strict'
import { hasActiveEntitlement, hasActivePlan } from '../lib/purchase-entitlements.js'

const now = Date.parse('2026-12-24T12:00:00.000Z')
const active = (plan, overrides = {}) => ({
  plan,
  active: true,
  expires_at: '2027-12-24T12:00:00.000Z',
  ...overrides,
})

test('CV download is unlocked by its own purchase, bundle, or full kit', () => {
  for (const plan of ['cv_download', 'bundle', 'full_kit']) {
    assert.equal(hasActiveEntitlement([active(plan)], 'cv_download', now), true)
  }
})

test('cover letter and interview prep recognise their bundle entitlements', () => {
  assert.equal(hasActiveEntitlement([active('bundle')], 'cover_letter', now), true)
  assert.equal(hasActiveEntitlement([active('full_kit')], 'cover_letter', now), true)
  assert.equal(hasActiveEntitlement([active('interview_prep')], 'interview_prep', now), true)
  assert.equal(hasActiveEntitlement([active('full_kit')], 'interview_prep', now), true)
})

test('inactive and expired purchases never unlock paid features', () => {
  assert.equal(hasActiveEntitlement([active('cv_download', { active: false })], 'cv_download', now), false)
  assert.equal(hasActiveEntitlement([active('cv_download', { expires_at: '2026-12-23T12:00:00.000Z' })], 'cv_download', now), false)
})

test('unknown features, unknown plans, and missing expiry are denied', () => {
  assert.equal(hasActiveEntitlement([active('unknown')], 'cv_download', now), false)
  assert.equal(hasActiveEntitlement([active('cv_download', { expires_at: '' })], 'cv_download', now), false)
  assert.equal(hasActiveEntitlement([active('full_kit')], 'unknown', now), false)
  assert.equal(hasActiveEntitlement(null, 'cv_download', now), false)
})

test('active plan checks reject inactive, expired, and missing-expiry records', () => {
  assert.equal(hasActivePlan([active('full_kit')], ['full_kit'], now), true)
  assert.equal(hasActivePlan([active('full_kit', { active: false })], ['full_kit'], now), false)
  assert.equal(hasActivePlan([active('full_kit', { expires_at: '2026-12-24T11:59:59.000Z' })], ['full_kit'], now), false)
  assert.equal(hasActivePlan([active('full_kit', { expires_at: '' })], ['full_kit'], now), false)
  assert.equal(hasActivePlan(null, ['full_kit'], now), false)
})
