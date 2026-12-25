const WORLDWIDE_TERMS = /\b(anywhere|worldwide|global|all countries|work from anywhere)\b/i;
const RESTRICTED_TERMS = /\b(only|must be based|based in|residents of|located in|eligible in|within)\b/i;

function clean(value) {
  return String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function classifyJobEligibility(job = {}) {
  const location = clean(job.location || job.jobGeo);
  const restrictions = Array.isArray(job.locationRestrictions)
    ? job.locationRestrictions.map(clean).filter(Boolean)
    : [];
  const combined = [...restrictions, location].filter(Boolean).join(' · ');
  if (!combined || /not specified|location not specified|unknown/i.test(combined)) {
    return { status: 'unclear', label: 'Eligibility unclear', detail: 'The source does not provide enough location information. Check the original listing before applying.' };
  }
  if (WORLDWIDE_TERMS.test(combined)) {
    return { status: 'worldwide', label: 'Worldwide stated', detail: 'The listing uses worldwide or anywhere language. Confirm any country exclusions and time-zone requirements on the employer’s page.' };
  }
  if (RESTRICTED_TERMS.test(combined) || restrictions.length) {
    return { status: 'restricted', label: 'Location restrictions', detail: \`The source lists geographic limits: \${combined}. Check whether your country or work location is accepted.\` };
  }
  return { status: 'location-specific', label: 'Location specified', detail: \`The listing names a location (\${combined}) but does not clearly state whether applicants elsewhere are accepted.\` };
}

export function getJobFreshness(job = {}, now = Date.now()) {
  const published = Date.parse(job.publishedAt || '');
  if (!Number.isFinite(published)) {
    return { status: 'unknown', label: 'Date unavailable', ageDays: null };
  }
  const ageDays = Math.max(0, Math.floor((now - published) / 86400000));
  if (ageDays <= 3) return { status: 'fresh', label: 'Posted recently', ageDays };
  if (ageDays <= 14) return { status: 'recent', label: \`\${ageDays} days old\`, ageDays };
  if (ageDays <= 30) return { status: 'aging', label: \`\${ageDays} days old\`, ageDays };
  return { status: 'stale', label: \`\${ageDays} days old\`, ageDays };
}

export function scoreJobListing(job = {}, now = Date.now()) {
  const completeness = [];
  const title = clean(job.title);
  const company = clean(job.company);
  const description = clean(job.description);
  const url = String(job.url || '');
  const freshness = getJobFreshness(job, now);
  const eligibility = classifyJobEligibility(job);
  let score = 0;
  if (title) { score += 15; completeness.push('Role title supplied'); }
  if (company && !/employer not disclosed/i.test(company)) { score += 15; completeness.push('Employer named'); }
  if (description.length >= 250) { score += 20; completeness.push('Detailed description'); }
  else if (description.length >= 80) { score += 12; completeness.push('Some role detail'); }
  if (/^https:\/\//i.test(url)) { score += 15; completeness.push('Secure application link'); }
  if (job.salary) { score += 10; completeness.push('Salary information supplied'); }
  if (freshness.status === 'fresh') score += 15;
  else if (freshness.status === 'recent') score += 10;
  else if (freshness.status === 'aging') score += 5;
  if (eligibility.status === 'worldwide' || eligibility.status === 'restricted') score += 10;
  return {
    score,
    band: score >= 80 ? 'High information' : score >= 55 ? 'Moderate information' : 'Limited information',
    freshness,
    eligibility,
    completeness,
    explanation: 'This score measures listing information and freshness only. It is not an employer verification, vacancy guarantee or candidate suitability score.',
  };
}
