const TERMINAL_STATUSES = new Set(['offer', 'rejected', 'ghosted'])

export function getApplicationInsights(applications = []) {
  const total = applications.length
  const count = status => applications.filter(app => app.status === status).length
  const interviews = count('interview')
  const offers = count('offer')
  const responses = interviews + offers + count('rejected')
  const progressed = interviews + offers
  const active = applications.filter(app => !TERMINAL_STATUSES.has(app.status))
  const withNextAction = active.filter(app => String(app.next_action || '').trim())
  return {
    total,
    applied: count('applied'),
    interviews,
    offers,
    rejected: count('rejected'),
    ghosted: count('ghosted'),
    responses,
    progressed,
    responseRate: total ? Math.round(responses / total * 100) : 0,
    interviewRate: total ? Math.round(progressed / total * 100) : 0,
    offerRate: progressed ? Math.round(offers / progressed * 100) : 0,
    active: active.length,
    withNextAction: withNextAction.length,
    missingNextAction: active.length - withNextAction.length,
  }
}

export function getMonthlyApplications(applications = [], now = new Date(), months = 6) {
  const result = []
  const current = new Date(now.getFullYear(), now.getMonth(), 1)
  for (let offset = months - 1; offset >= 0; offset -= 1) {
    const date = new Date(current.getFullYear(), current.getMonth() - offset, 1)
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    const count = applications.filter(app => String(app.applied_date || '').slice(0, 7) === key).length
    result.push({
      key,
      label: date.toLocaleDateString('en', { month: 'short' }),
      count,
    })
  }
  return result
}

export function getNextActionQueue(applications = []) {
  return applications
    .filter(app => String(app.next_action || '').trim() && !TERMINAL_STATUSES.has(app.status))
    .sort((a, b) => String(b.updated || b.created || '').localeCompare(String(a.updated || a.created || '')))
}
