const DAY_MS = 24 * 60 * 60 * 1000

function validDate(value) {
  if (!value) return null
  const timestamp = new Date(value).getTime()
  return Number.isFinite(timestamp) ? timestamp : null
}

export function getDashboardMetrics(applications = [], now = new Date()) {
  const items = Array.isArray(applications) ? applications.filter(item => item && typeof item === 'object') : []
  const nowMs = now.getTime()
  const inLastSevenDays = items.filter(item => {
    // Measure job-search activity by the date the user actually applied,
    // not when the record was created/imported into KaziKit.
    const appliedAt = validDate(item.applied_date)
    const age = appliedAt === null ? null : nowMs - appliedAt
    return age !== null && age >= 0 && age < 7 * DAY_MS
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

export function getApplicationHealth(applications = [], recentCount) {
  const count = Number.isFinite(recentCount)
    ? recentCount
    : getDashboardMetrics(applications).thisWeek
  if (count >= 5) return { score: 'Strong', color: 'var(--green)', bg: 'var(--green-light)', msg: 'You’re applying consistently. Keep the momentum going.' }
  if (count >= 1) return { score: 'Active', color: 'var(--amber)', bg: 'var(--amber-light)', msg: count === 1 ? 'You have started logging applications. Keep a steady rhythm and review your follow-ups.' : 'Good start. Review your target roles and keep a steady rhythm.' }
  return { score: 'Getting started', color: '#072A24', bg: '#E4EEEA', msg: 'Log your applications here so you can track your progress.' }
}

export function getNextAction(applications = [], now = new Date()) {
  const items = Array.isArray(applications) ? applications.filter(item => item && typeof item === 'object') : []
  const nowMs = now.getTime()
  const overdue = items
    .filter(item => item.status === 'applied')
    .map(item => ({ ...item, followUpAge: nowMs - (validDate(item.applied_date || item.created) ?? nowMs) }))
    .filter(item => item.followUpAge >= 5 * DAY_MS)
    .sort((a, b) => b.followUpAge - a.followUpAge)

  if (overdue.length) return { type: 'followup', count: overdue.length, app: overdue[0] }
  const interviews = items.filter(item => item.status === 'interview')
  if (interviews.length) return { type: 'interview', count: interviews.length }
  return null
}

export async function fetchAllPages(getPage, perPage = 200) {
  const firstPage = await getPage(1, perPage)
  const items = Array.isArray(firstPage.items) ? firstPage.items.filter(item => item && typeof item === 'object') : []
  const totalPages = Math.max(1, Number(firstPage.totalPages) || 1)
  for (let page = 2; page <= totalPages; page += 1) {
    const result = await getPage(page, perPage)
    if (Array.isArray(result.items)) items.push(...result.items.filter(item => item && typeof item === 'object'))
  }
  return items
}
