function cleanText(value) {
  return String(value ?? '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function safeUrl(value) {
  try {
    const url = new URL(String(value || ''));
    return url.protocol === 'https:' && url.hostname === 'himalayas.app' ? url.href : '';
  } catch {
    return '';
  }
}

function formatSalary(raw) {
  const min = raw.minSalary == null || raw.minSalary === '' ? Number.NaN : Number(raw.minSalary);
  const max = raw.maxSalary == null || raw.maxSalary === '' ? Number.NaN : Number(raw.maxSalary);
  if (!Number.isFinite(min) && !Number.isFinite(max)) return '';
  const number = value => new Intl.NumberFormat('en', { maximumFractionDigits: 0 }).format(value);
  const range = Number.isFinite(min) && Number.isFinite(max)
    ? min === max ? number(min) : `${number(min)}–${number(max)}`
    : number(Number.isFinite(min) ? min : max);
  return [cleanText(raw.currency), range, cleanText(raw.salaryPeriod || 'annual')].filter(Boolean).join(' ');
}

export function normalizeHimalayasJob(raw, now = Date.now()) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.guid || '').trim();
  const title = cleanText(raw.title);
  const company = cleanText(raw.companyName);
  const url = safeUrl(raw.applicationLink);
  if (!id || !title || !company || !url) return null;

  const expiry = Number(raw.expiryDate);
  if (Number.isFinite(expiry) && expiry > 0 && expiry * 1000 <= now) return null;
  const published = Number(raw.pubDate);
  const restrictions = Array.isArray(raw.locationRestrictions)
    ? raw.locationRestrictions.map(cleanText).filter(Boolean)
    : [];
  const timezone = Array.isArray(raw.timezoneRestrictions)
    ? raw.timezoneRestrictions.filter(value => Number.isFinite(Number(value)))
    : [];
  const categories = Array.isArray(raw.categories) ? raw.categories.map(cleanText).filter(Boolean) : [];
  const seniority = Array.isArray(raw.seniority) ? raw.seniority.map(cleanText).filter(Boolean) : [];

  return {
    id: `himalayas-${id}`,
    sourceId: id,
    source: 'Himalayas',
    title,
    company,
    url,
    category: categories[0] || 'Remote roles',
    jobType: cleanText(raw.employmentType) || 'Not specified',
    location: restrictions.length ? restrictions.join(', ') : 'Worldwide',
    locationRestrictions: restrictions,
    level: seniority.join(' · ') || 'Not specified',
    salary: formatSalary(raw),
    publishedAt: Number.isFinite(published) && published > 0 ? new Date(published * 1000).toISOString() : null,
    description: cleanText(raw.excerpt || raw.description).slice(0, 6000),
    tags: [...new Set([...categories, ...seniority].filter(Boolean))],
    expiryDate: Number.isFinite(expiry) && expiry > 0 ? new Date(expiry * 1000).toISOString() : null,
    verified: null,
    timezoneRestrictions: timezone,
  };
}

export function normalizeHimalayasJobs(payload, now = Date.now()) {
  const jobs = Array.isArray(payload?.jobs) ? payload.jobs : [];
  const unique = new Map();
  for (const raw of jobs) {
    const job = normalizeHimalayasJob(raw, now);
    if (job) unique.set(job.id, job);
  }
  return [...unique.values()].sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''));
}
