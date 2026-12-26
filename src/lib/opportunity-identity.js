const TRACKING_PARAMS = /^(utm_[a-z0-9_]+|fbclid|gclid|ref|source|campaign)$/i;

function normalizeSource(value) {
  return String(value ?? '').trim().toLocaleLowerCase()
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function canonicalizeOpportunityUrl(value) {
  try {
    const url = new URL(String(value ?? ''));
    if (url.protocol !== 'https:') return '';
    url.hash = '';
    url.hostname = url.hostname.toLocaleLowerCase();
    for (const key of [...url.searchParams.keys()]) {
      if (TRACKING_PARAMS.test(key)) url.searchParams.delete(key);
    }
    url.searchParams.sort();
    if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, '');
    return url.href;
  } catch {
    return '';
  }
}

/**
 * Adds stable, provider-scoped identity metadata to an already-normalized
 * job. Different providers remain distinct records even when their URLs or
 * role/employer text happen to match; cross-source matches remain candidates.
 */
export function createOpportunityIdentity(job) {
  if (!job || typeof job !== 'object' || Array.isArray(job)) {
    throw new TypeError('A normalized opportunity object is required');
  }
  const source = String(job.source ?? '').trim();
  const sourceSlug = normalizeSource(source);
  const sourceId = String(job.sourceId ?? '').trim();
  const canonicalUrl = canonicalizeOpportunityUrl(job.url);
  const title = String(job.title ?? '').trim();
  const company = String(job.company ?? '').trim();
  if (!sourceSlug || !title || !company || !canonicalUrl) {
    throw new TypeError('Opportunity source, title, employer and secure application URL are required');
  }
  const sourceKey = sourceId
    ? `${sourceSlug}:${sourceId}`
    : `${sourceSlug}:url:${canonicalUrl}`;
  const opportunityId = `opp_${sourceKey}`;
  return {
    ...job,
    opportunityId,
    sourceKey,
    canonicalUrl,
    identityVersion: 1,
  };
}

export const OPPORTUNITY_IDENTITY_CONTRACT = Object.freeze({
  version: 1,
  scope: 'provider-scoped',
  requiresHttps: true,
  crossSourceMerge: false,
  trackingParametersRemoved: true,
});
