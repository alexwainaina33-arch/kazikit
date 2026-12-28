import test from 'node:test'
import assert from 'node:assert/strict'
import { getDashboardMetrics, getApplicationHealth, getNextAction, fetchAllPages } from '../src/lib/dashboard-intelligence.js'

const now = new Date('2026-12-26T12:00:00.000Z')

test('dashboard metrics count each application stage without inventing a response rate', () => {
  const applications = [
    { status: 'applied', created: '2026-12-26T10:00:00.000Z', applied_date: '2026-12-26', applied_date: '2026-12-26' },
    { status: 'interview', created: '2026-12-25T10:00:00.000Z', applied_date: '2026-12-25' },
    { status: 'offer', created: '2026-12-24T10:00:00.000Z', applied_date: '2026-12-24' },
    { status: 'rejected', created: '2026-12-23T10:00:00.000Z', applied_date: '2026-12-23' },
    { status: 'ghosted', created: '2026-12-22T10:00:00.000Z', applied_date: '2026-12-22' },
  ]
  assert.deepEqual(getDashboardMetrics(applications, now), {
    total: 5, thisWeek: 5, interviews: 1, offers: 1, rejected: 1, ghosted: 1, awaitingResponse: 1,
  })
})

test('awaiting response counts only applications still marked applied', () => {
  const applications = [
    { status: 'applied', created: '2026-12-26T10:00:00.000Z', applied_date: '2026-12-26' },
    { status: 'ghosted', created: '2026-12-26T10:00:00.000Z', applied_date: '2026-12-26' },
    { status: 'interview', created: '2026-12-26T10:00:00.000Z', applied_date: '2026-12-26' },
  ]
  assert.equal(getDashboardMetrics(applications, now).awaitingResponse, 1)
})

test('last-seven-days activity excludes old, future and invalid dates', () => {
  const applications = [
    { status: 'applied', created: '2026-12-19T11:59:59.999Z', applied_date: '2026-12-19T11:59:59.999Z' },
    { status: 'applied', created: '2026-12-19T12:00:00.000Z', applied_date: '2026-12-19T12:00:00.000Z' },
    { status: 'applied', created: '2026-12-19T12:00:00.001Z', applied_date: '2026-12-19T12:00:00.001Z' },
    { status: 'applied', created: '2026-12-27T12:00:00.000Z', applied_date: '2026-12-27T12:00:00.000Z' },
    { status: 'applied', created: 'not-a-date', applied_date: 'not-a-date' },
  ]
  assert.equal(getDashboardMetrics(applications, now).thisWeek, 1)
})

test('seven-day activity uses the actual applied date instead of record creation time', () => {
  const applications = [
    { status: 'applied', created: '2026-12-26T11:00:00.000Z', applied_date: '2026-12-05' },
    { status: 'applied', created: '2026-12-26T11:00:00.000Z', applied_date: '2026-12-28' },
    { status: 'interview', created: '2026-12-01T11:00:00.000Z', applied_date: '2026-12-24' },
    { status: 'offer', created: '2026-12-26T11:00:00.000Z', applied_date: '2026-11-24' },
  ]
  assert.equal(getDashboardMetrics(applications, now).thisWeek, 1)
})

test('missing applied dates do not count record creation as job-search activity', () => {
  const applications = [{ status: 'applied', created: '2026-12-26T10:00:00.000Z' }]
  assert.equal(getDashboardMetrics(applications, now).thisWeek, 0)
})

test('empty or malformed application collections produce safe zero metrics', () => {
  assert.deepEqual(getDashboardMetrics([], now), {
    total: 0, thisWeek: 0, interviews: 0, offers: 0, rejected: 0, ghosted: 0, awaitingResponse: 0,
  })
  assert.equal(getDashboardMetrics(null, now).total, 0)
})

test('health score does not count future application timestamps as recent activity', () => {
  const apps = [{ created: '2026-12-27T12:00:00.000Z', applied_date: '2026-12-27T12:00:00.000Z' }, { created: 'invalid' }]
  assert.equal(getApplicationHealth(apps, getDashboardMetrics(apps, now).thisWeek).score, 'Getting started')
})

test('follow-up queue chooses the oldest valid applied record and ignores invalid/future dates', () => {
  const apps = [
    { id: 'newer', status: 'applied', applied_date: '2026-12-18T12:00:00.000Z' },
    { id: 'oldest', status: 'applied', applied_date: '2026-12-01T12:00:00.000Z' },
    { id: 'invalid', status: 'applied', applied_date: 'not-a-date' },
    { id: 'future', status: 'applied', applied_date: '2027-01-01T12:00:00.000Z' },
    { id: 'interview', status: 'interview', applied_date: '2026-11-01T12:00:00.000Z' },
  ]
  const next = getNextAction(apps, now)
  assert.equal(next.type, 'followup')
  assert.equal(next.count, 2)
  assert.equal(next.app.id, 'oldest')
})

test('invalid dates never enter the follow-up queue', () => {
  assert.equal(getNextAction([{ status: 'applied', created: 'invalid' }], now), null)
})

test('fetchAllPages loads every server-reported page in order', async () => {
  const calls = []
  const pages = [
    { items: [{ id: 1 }, { id: 2 }], totalPages: 3 },
    { items: [{ id: 3 }, { id: 4 }], totalPages: 3 },
    { items: [{ id: 5 }], totalPages: 3 },
  ]
  const result = await fetchAllPages(async (page, perPage) => {
    calls.push({ page, perPage })
    return pages[page - 1]
  }, 2)
  assert.deepEqual(result.map(item => item.id), [1, 2, 3, 4, 5])
  assert.deepEqual(calls, [{ page: 1, perPage: 2 }, { page: 2, perPage: 2 }, { page: 3, perPage: 2 }])
})

test('fetchAllPages handles an empty result without requesting extra pages', async () => {
  let calls = 0
  const result = await fetchAllPages(async () => {
    calls += 1
    return { items: [], totalPages: 0 }
  })
  assert.deepEqual(result, [])
  assert.equal(calls, 1)
})

test('dashboard intelligence safely ignores null and primitive records', () => {
  const apps = [null, undefined, 'bad-record', 42, { status: 'applied', created: '2026-12-26T10:00:00.000Z', applied_date: '2026-12-26' }]
  const metrics = getDashboardMetrics(apps, now)
  assert.equal(metrics.total, 1)
  assert.equal(metrics.awaitingResponse, 1)
  assert.equal(getNextAction([null, { status: 'applied', created: 'invalid' }], now), null)
})


test('fetchAllPages discards malformed records returned by any page', async () => {
  const pages = [
    { items: [null, { id: 'valid-1' }, 'bad'], totalPages: 2 },
    { items: [{ id: 'valid-2' }, undefined, 7], totalPages: 2 },
  ]
  const result = await fetchAllPages(async page => pages[page - 1])
  assert.deepEqual(result.map(item => item.id), ['valid-1', 'valid-2'])
})
