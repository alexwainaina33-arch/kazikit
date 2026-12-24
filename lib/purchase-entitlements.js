const ENTITLEMENTS = Object.freeze({
  cv_download: ['cv_download', 'bundle', 'full_kit'],
  cover_letter: ['cover_letter', 'bundle', 'full_kit'],
  interview_prep: ['interview_prep', 'full_kit'],
  unlimited_applications: ['full_kit'],
})

export function hasActiveEntitlement(purchases, feature, now = Date.now()) {
  const eligiblePlans = ENTITLEMENTS[feature]
  if (!eligiblePlans || !Array.isArray(purchases)) return false

  return purchases.some(purchase => {
    if (!eligiblePlans.includes(purchase?.plan) || purchase.active !== true) return false
    const expiry = Date.parse(purchase.expires_at || '')
    return Number.isFinite(expiry) && expiry > now
  })
}
