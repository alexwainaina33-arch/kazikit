const ENTITLEMENTS = Object.freeze({
  cv_download: ['cv_download', 'bundle', 'full_kit'],
  cover_letter: ['cover_letter', 'bundle', 'full_kit'],
  interview_prep: ['interview_prep', 'full_kit'],
  unlimited_applications: ['full_kit'],
})

export function hasActivePlan(purchases, plans, now = Date.now()) {
  if (!Array.isArray(purchases) || !Array.isArray(plans)) return false

  return purchases.some(purchase => {
    if (!plans.includes(purchase?.plan) || purchase.active !== true) return false
    const expiry = Date.parse(purchase.expires_at || '')
    return Number.isFinite(expiry) && expiry > now
  })
}

export function hasActiveEntitlement(purchases, feature, now = Date.now()) {
  const eligiblePlans = ENTITLEMENTS[feature]
  return eligiblePlans ? hasActivePlan(purchases, eligiblePlans, now) : false
}
