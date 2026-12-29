function parseDate(value) {
  if (!value) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
}

/**
 * Reports only evidence present in a provider listing. An expired advertised
 * date is a reason to re-check the source, not proof that a vacancy is closed.
 */
export function getVacancyEvidence(job = {}, now = Date.now()) {
  const expiry = parseDate(job.expiryDate);
  const checked = parseDate(job.sourceCheckedAt);
  const published = parseDate(job.publishedAt);
  let expiryStatus = 'not-supplied';
  if (expiry !== null) {
    const daysRemaining = Math.ceil((expiry - now) / 86400000);
    if (daysRemaining < 0) expiryStatus = 'advertised-expiry-passed';
    else if (daysRemaining <= 7) expiryStatus = 'advertised-expiry-soon';
    else expiryStatus = 'advertised-expiry-upcoming';
  }
  return {
    expiryStatus,
    expiryDate: expiry === null ? null : new Date(expiry).toISOString(),
    daysUntilExpiry: expiry === null ? null : Math.ceil((expiry - now) / 86400000),
    sourceCheckedAt: checked === null ? null : new Date(checked).toISOString(),
    publishedAt: published === null ? null : new Date(published).toISOString(),
    status: expiryStatus === 'advertised-expiry-passed' ? 'recheck-source' : 'source-evidence-only',
    explanation: expiryStatus === 'advertised-expiry-passed'
      ? 'The provider-supplied expiry date has passed. The vacancy may have closed or the listing may be outdated; check the original employer page.'
      : 'Provider dates and KaziKit retrieval time are evidence only. They do not confirm that the vacancy is still open.',
  };
}
