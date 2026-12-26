const DAY_MS = 24 * 60 * 60 * 1000

export function getDashboardMetrics(applications = [], now = new Date()) {
  const items = Array.isArray(applications) ? applications : []
  const nowMs = now.getTime()
  const inLastSevenDays = items.filter(item => {
    const created = new Date(item.created).getTime()
    const age = nowMs - created
    return Number.isFinite(created) && age >= 0 && age < 7 * DAY_MS
  })

  return {
    total: items.length,
    thisWeek: inLastSevenDays.length,
    interviews: items.filter(item => item.status === 'interview').length,
    offers: items.filter(item => item.status === 'offer').length,
    rejected: items.filter(item => item.status === 'rejected').length,
    ghosted: items.filter(item => item.status === 'ghosted').length,
    awaitingResponse: items.filter(item => item.status === 'applied').length,
  }
}
