export const JOBICY_API = 'https://jobicy.com/api/jobs?count=100&geo=apac,emea,anywhere';
export const JOBICY_SOURCE = 'Jobicy';

function cleanText(value) {
  return String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&#39;/gi, "'").replace(/\s+/g, ' ').trim();
}

function salaryText(raw) {
  const min = Number(raw.salaryMin);
  const max = Number(raw.salaryMax);
  const currency = cleanText(raw.salaryCurrency);
  const period = cleanText(raw.salaryPeriod);
  if (!Number.isFinite(min) && !Number.isFinite(max)) return '';
  const format = value => Number.isFinite(value) ? new Intl.NumberFormat('en', { maximumFractionDigits: 0 }).format(value) : '';
  const range = Number.isFinite(min) && Number.isFinite(max)
    ? min === max ? format(min) : `${format(min)}–${format(max)}`
    : format(Number.isFinite(min) ? min : max);
  return [currency, range, period].filter(Boolean).join(' ');
}

export function normalizeRemoteJob(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = raw.id == null ? '' : String(raw.id);
  const url = String(raw.url ?? '');
  const title = cleanText(raw.jobTitle);
  const company = cleanText(raw.companyName) || 'Employer not disclosed';
  if (!id || !title || !/^https:\/\/jobicy\.com\//i.test(url)) return null;
  const date = raw.pubDate ? new Date(raw.pubDate) : null;
  const categories = Array.isArray(raw.jobIndustry) ? raw.jobIndustry.map(cleanText).filter(Boolean) : [];
  const types = Array.isArray(raw.jobType) ? raw.jobType.map(cleanText).filter(Boolean) : [];
  return {
    id,
    source: JOBICY_SOURCE,
    title,
    company,
    url,
    category: categories.join(' · ') || 'Other',
    jobType: types.join(' · ') || 'Not specified',
    location: cleanText(raw.jobGeo) || 'Anywhere',
    level: cleanText(raw.jobLevel) || 'Not specified',
    salary: salaryText(raw),
    publishedAt: date && !Number.isNaN(date.getTime()) ? date.toISOString() : null,
    description: cleanText(raw.jobExcerpt || raw.jobDescription),
    tags: [...new Set([...categories, ...(Array.isArray(raw.jobLevelSlugs) ? raw.jobLevelSlugs : [])].map(cleanText).filter(Boolean))],
    expiryDate: raw.expiryDate || null,
  };
}

export function normalizeRemoteJobs(payload) {
  const jobs = Array.isArray(payload?.jobs) ? payload.jobs : [];
  const unique = new Map();
  for (const raw of jobs) {
    const job = normalizeRemoteJob(raw);
    if (job) unique.set(job.id, job);
  }
  return [...unique.values()].sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''));
}

export function filterRemoteJobs(jobs, { search = '', category = 'all', location = 'all', type = 'all' } = {}) {
  const term = String(search).trim().toLocaleLowerCase();
  return jobs.filter(job => {
    const searchable = [job.title, job.company, job.category, job.location, job.level, job.description, ...job.tags].join(' ').toLocaleLowerCase();
    if (term && !searchable.includes(term)) return false;
    if (category !== 'all' && !job.category.split(' · ').includes(category)) return false;
    if (type !== 'all' && !job.jobType.toLocaleLowerCase().split(' · ').includes(type)) return false;
    const place = job.location.toLocaleLowerCase();
    if (location === 'kenya' && !/(kenya|africa|emea|apac|anywhere|worldwide|global)/i.test(place)) return false;
    if (location === 'worldwide' && !/(anywhere|worldwide|global)/i.test(place)) return false;
    return true;
  });
}

export function getJobCategories(jobs) {
  return [...new Set(jobs.flatMap(job => job.category.split(' · ')).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

export function getJobTypes(jobs) {
  return [...new Set(jobs.flatMap(job => job.jobType.split(' · ')).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

export function getJobCacheExpiry(now = Date.now()) {
  return now + 60 * 60 * 1000;
}
