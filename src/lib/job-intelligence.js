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
  if (RESTRICTED_TERMS.test(combined) || restrictions.length) {
    return { status: 'restricted', label: 'Location restrictions', detail: `The source lists geographic limits: ${combined}. Check whether your country or work location is accepted.` };
  }
  if (WORLDWIDE_TERMS.test(combined)) {
    return { status: 'worldwide', label: 'Worldwide stated', detail: 'The listing uses worldwide or anywhere language. Confirm any country exclusions and time-zone requirements on the employer’s page.' };
  }
  return { status: 'location-specific', label: 'Location specified', detail: `The listing names a location (${combined}) but does not clearly state whether applicants elsewhere are accepted.` };
}


const COUNTRY_ALIASES = {
  'united states': ['united states', 'usa', 'us', 'u s a', 'u s'],
  'united kingdom': ['united kingdom', 'uk', 'u k', 'great britain', 'britain'],
  'south korea': ['south korea', 'republic of korea'],
  'uae': ['uae', 'united arab emirates'],
  'czechia': ['czechia', 'czech republic'],
  'russia': ['russia', 'russian federation'],
};
const REGION_TERMS = /\b(emea|apac|europe|asia|africa|north america|south america|eu|european union|latin america|middle east)\b/i;

function normalizedCountry(value) {
  return clean(value).toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function countryMatches(text, country) {
  const target = normalizedCountry(country);
  const aliasGroup = Object.entries(COUNTRY_ALIASES).find(([key, values]) => key === target || values.includes(target));
  const aliases = aliasGroup ? [aliasGroup[0], ...aliasGroup[1]] : [target];
  const source = ` ${normalizedCountry(text)} `;
  return aliases.some(alias => source.includes(` ${normalizedCountry(alias)} `));
}

export function checkJobCountryEligibility(job = {}, country = '') {
  const requestedCountry = clean(country);
  if (!requestedCountry) return { status: 'not-checked', label: 'Country not checked', detail: 'Enter your country to compare it with the location information supplied by the job source.' };
  const restrictions = Array.isArray(job.locationRestrictions) ? job.locationRestrictions.map(clean).filter(Boolean) : [];
  const location = clean(job.location || job.jobGeo);
  const evidence = [...restrictions, location].filter(Boolean);
  if (!evidence.length || /not specified|unknown/i.test(evidence.join(' '))) {
    return { status: 'unclear', label: 'Check country eligibility', detail: 'The source does not provide enough location information to assess this country.' };
  }
  if (evidence.some(item => countryMatches(item, requestedCountry))) {
    return { status: 'listed', label: 'Country named by source', detail: 'Your country appears in the source location information. Confirm the employer accepts your work arrangement and legal work status.' };
  }
  if (restrictions.length && restrictions.some(item => REGION_TERMS.test(item))) {
    return { status: 'unclear', label: 'Regional restriction needs checking', detail: 'The source gives a broad region rather than a country-by-country list. Check the original listing for your country.' };
  }
  const explicitLimits = evidence.filter(item => /\\b(only|must be based|residents of|eligible in|located in|based in)\\b/i.test(item));
  if (explicitLimits.length) {
    return { status: 'restricted', label: 'Country not in stated restriction', detail: `The source states a geographic restriction (${explicitLimits.join('; ')}) that does not name ${requestedCountry}. Treat this as potentially ineligible and confirm with the employer.` };
  }
  if (WORLDWIDE_TERMS.test(evidence.join(' '))) {
    return { status: 'worldwide', label: 'Worldwide stated', detail: 'The source says worldwide or anywhere, but this is not a guarantee. Confirm exclusions, work authorisation and time-zone requirements.' };
  }
  return { status: 'unclear', label: 'Country eligibility unclear', detail: 'The source names a location but does not establish whether applicants in your country are accepted.' };
}

export function getJobFreshness(job = {}, now = Date.now()) {
  const published = Date.parse(job.publishedAt || '');
  if (!Number.isFinite(published)) {
    return { status: 'unknown', label: 'Date unavailable', ageDays: null };
  }
  const ageDays = Math.max(0, Math.floor((now - published) / 86400000));
  if (ageDays <= 3) return { status: 'fresh', label: 'Posted recently', ageDays };
  if (ageDays <= 14) return { status: 'recent', label: `${ageDays} days old`, ageDays };
  if (ageDays <= 30) return { status: 'aging', label: `${ageDays} days old`, ageDays };
  return { status: 'stale', label: `${ageDays} days old`, ageDays };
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
