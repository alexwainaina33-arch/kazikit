import test from 'node:test'
import assert from 'node:assert/strict'
import { getDashboardMetrics } from '../src/lib/dashboard-intelligence.js'

const now = new Date('2026-12-26T12:00:00.000Z')

test('dashboard metrics count each application stage without inventing a response rate', () => {
  const applications = [
    { status: 'applied', created: '2026-12-26T10:00:00.000Z' },
    { status: 'interview', created: '2026-12-25T10:00:00.000Z' },
    { status: 'offer', created: '2026-12-24T10:00:00.000Z' },
    { status: 'rejected', created: '2026-12-23T10:00:00.000Z' },
    { status: 'ghosted', created: '2026-12-22T10:00:00.000Z' },
  ]
  assert.deepEqual(getDashboardMetrics(applications, now), {
    total: 5,
    thisWeek: 5,
    interviews: 1,
    offers: 1,
    rejected: 1,
    ghosted: 1,
    awaitingResponse: 1,
  })
})

test('awaiting response counts only applications still marked applied', () => {
  const applications = [
    { status: 'applied', created: '2026-12-26T10:00:00.000Z' },
    { status: 'ghosted', created: '2026-12-26T10:00:00.000Z' },
    { status: 'interview', created: '2026-12-26T10:00:00.000Z' },
  ]
  assert.equal(getDashboardMetrics(applications, now).awaitingResponse, 1)
})

test('last-seven-days activity excludes old, future and invalid dates', () => {
  const applications = [
    { status: 'applied', created: '2026-12-19T11:59:59.999Z' },
    { status: 'applied', created: '2026-12-19T12:00:00.000Z' },
    { status: 'applied', created: '2026-12-19T12:00:00.001Z' },
    { status: 'applied', created: '2026-12-27T12:00:00.000Z' },
    { status: 'applied', created: 'not-a-date' },
  ]
  assert.equal(getDashboardMetrics(applications, now).thisWeek, 1)
})

test('empty or malformed application collections produce safe zero metrics', () => {
  assert.deepEqual(getDashboardMetrics([], now), {
    total: 0,
    thisWeek: 0,
    interviews: 0,
    offers: 0,
    rejected: 0,
    ghosted: 0,
    awaitingResponse: 0,
  })
  assert.equal(getDashboardMetrics(null, now).total, 0)
})
