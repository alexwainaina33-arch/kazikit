import test from 'node:test'
import assert from 'node:assert/strict'
import { getApplicationInsights, getMonthlyApplications, getNextActionQueue } from '../src/lib/application-insights.js'

test('application insights calculate funnel rates and active follow-up coverage', () => {
  const apps = [
    { status: 'applied', next_action: 'Email recruiter' },
    { status: 'interview', next_action: '' },
    { status: 'offer' },
    { status: 'rejected' },
    { status: 'ghosted', next_action: 'Archive' },
  ]
  assert.deepEqual(getApplicationInsights(apps), {
    total: 5, applied: 1, interviews: 1, offers: 1, rejected: 1, ghosted: 1,
    responses: 3, progressed: 2, responseRate: 60, interviewRate: 40,
    offerRate: 50, active: 2, withNextAction: 1, missingNextAction: 1,
  })
})

test('monthly application trend returns chronological months including empty months', () => {
  const months = getMonthlyApplications([
    { applied_date: '2026-11-04' },
    { applied_date: '2026-12-18' },
    { applied_date: '2026-12-22' },
  ], new Date(2026, 11, 25), 3)
  assert.deepEqual(months.map(item => item.key), ['2026-10', '2026-11', '2026-12'])
  assert.deepEqual(months.map(item => item.count), [0, 1, 2])
})

test('ISO timestamp application dates are counted in their calendar month', () => {
  const months = getMonthlyApplications([
    { applied_date: '2026-12-25T00:00:00.000Z' },
  ], new Date(2026, 11, 25), 2)
  assert.deepEqual(months.map(item => item.key), ['2026-11', '2026-12'])
  assert.deepEqual(months.map(item => item.count), [0, 1])
})

test('next action queue excludes closed outcomes and prioritises recent updates', () => {
  const queue = getNextActionQueue([
    { id: 'old', status: 'applied', next_action: 'Follow up', updated: '2026-10-01' },
    { id: 'closed', status: 'rejected', next_action: 'Archive', updated: '2026-12-20' },
    { id: 'new', status: 'interview', next_action: 'Prepare examples', updated: '2026-12-22' },
    { id: 'blank', status: 'applied', next_action: '  ' },
  ])
  assert.deepEqual(queue.map(app => app.id), ['new', 'old'])
})
