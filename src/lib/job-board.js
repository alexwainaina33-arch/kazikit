export const JOBICY_API = 'https://jobicy.com/api/jobs?count=100&geo=usa,canada,europe,uk,latam,apac,emea,anywhere';
export const REMOTE_OK_API = 'https://remoteok.com/api';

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

export function normalizeJobicyJob(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const sourceId = raw.id == null ? '' : String(raw.id);
  const url = String(raw.url ?? '');
  const title = cleanText(raw.jobTitle);
  const company = cleanText(raw.companyName) || 'Employer not disclosed';
  if (!sourceId || !title || !/^https:\/\/jobicy\.com\//i.test(url)) return null;
  const date = raw.pubDate ? new Date(raw.pubDate) : null;
  const categories = Array.isArray(raw.jobIndustry) ? raw.jobIndustry.map(cleanText).filter(Boolean) : [];
  const types = Array.isArray(raw.jobType) ? raw.jobType.map(cleanText).filter(Boolean) : [];
  return {
    id: `jobicy-${sourceId}`,
    sourceId,
    source: 'Jobicy',
    title,
    company,
    url,
    category: categories.join(' · ') || 'Other',
    jobType: types.join(' · ') || 'Not specified',
    location: cleanText(raw.jobGeo) || 'Anywhere',
    level: cleanText(raw.jobLevel) || 'Not specified',
    salary: salaryText(raw),
    publishedAt: date && !Number.isNaN(date.getTime()) ? date.toISOString() : null,
    description: cleanText([raw.jobExcerpt, raw.jobDescription].filter(Boolean).join(' ')).slice(0, 6000),
    tags: [...new Set([...categories, ...(Array.isArray(raw.jobLevelSlugs) ? raw.jobLevelSlugs : [])].map(cleanText).filter(Boolean))],
    expiryDate: raw.expiryDate || null,
    verified: null,
  };
}

export function normalizeRemoteOkJob(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const sourceId = raw.id == null ? '' : String(raw.id);
  const url = String(raw.url || raw.apply_url || '');
  const title = cleanText(raw.position);
  const company = cleanText(raw.company);
  if (!sourceId || !title || !company || !/^https:\/\/(www\.)?remoteok\.com\//i.test(url)) return null;
  const date = raw.date ? new Date(raw.date) : null;
  const tags = Array.isArray(raw.tags) ? raw.tags.map(cleanText).filter(Boolean) : [];
  return {
    id: `remoteok-${sourceId}`,
    sourceId,
    source: 'Remote OK',
    title,
    company,
    url,
    category: 'Remote roles',
    jobType: 'Not specified',
    location: cleanText(raw.location) || 'Location not specified',
    level: 'Not specified',
    salary: '',
    publishedAt: date && !Number.isNaN(date.getTime()) ? date.toISOString() : null,
    description: cleanText(raw.description).slice(0, 6000),
    tags,
    expiryDate: null,
    verified: raw.verified === true,
  };
}

export function normalizeRemoteJobs(payload) {
  const jobs = Array.isArray(payload?.jobs) ? payload.jobs : [];
  const unique = new Map();
  for (const raw of jobs) {
    const job = normalizeJobicyJob(raw);
    if (job) unique.set(job.id, job);
  }
  return [...unique.values()];
}

export function normalizeRemoteOkJobs(payload) {
  if (!Array.isArray(payload)) return [];
  const unique = new Map();
  for (const raw of payload) {
    const job = normalizeRemoteOkJob(raw);
    if (job) unique.set(job.id, job);
  }
  return [...unique.values()];
}

export function combineJobFeeds(jobicyPayload, remoteOkPayload) {
  const combined = [...normalizeRemoteJobs(jobicyPayload), ...normalizeRemoteOkJobs(remoteOkPayload)];
  const unique = new Map(combined.map(job => [job.id, job]));
  return [...unique.values()].sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''));
}

export function classifyWorkplace(job) {
  const text = [job?.title, job?.location, job?.description, job?.jobType, ...(Array.isArray(job?.tags) ? job.tags : [])]
    .filter(Boolean).join(' ').toLocaleLowerCase();
  const remote = /\b(remote(?:[- ](?:first|only|work|role|position))?|fully remote|work from anywhere|distributed team|telecommut(?:e|ing))\b/i.test(text);
  const hybrid = /\bhybrid\b/i.test(text);
  const onsite = /\b(on[- ]?site|in[- ]office|office[- ]based|in person|in-person)\b/i.test(text);
  const matches = [remote, hybrid, onsite].filter(Boolean).length;
  if (matches > 1) return { status: 'mixed', label: 'Work mode unclear' };
  if (hybrid) return { status: 'hybrid', label: 'Hybrid' };
  if (onsite) return { status: 'on-site', label: 'On-site' };
  if (remote) return { status: 'remote', label: 'Remote' };
  return { status: 'unspecified', label: 'Work mode not specified' };
}

export function getJobSources(jobs) {
  return [...new Set(jobs.map(job => String(job.source || '').trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));
}

export function normalizeJobSearchText(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function scoreJobSearchRelevance(job = {}, search = '') {
  const terms = normalizeJobSearchText(search).split(/\s+/).filter(Boolean);
  if (!terms.length) return 0;
  const fields = [
    { value: job.title, weight: 6 },
    { value: job.company, weight: 4 },
    { value: job.tags, weight: 4 },
    { value: job.category, weight: 3 },
    { value: job.level, weight: 2 },
    { value: job.location, weight: 2 },
    { value: job.jobType, weight: 2 },
    { value: job.description, weight: 1 },
  ];
  const normalized = fields.map(field => ({
    weight: field.weight,
    text: normalizeJobSearchText(Array.isArray(field.value) ? field.value.join(' ') : field.value),
  }));
  if (!terms.every(term => normalized.some(field => field.text.includes(term)))) return 0;
  return terms.reduce((total, term) => {
    const best = Math.max(...normalized.map(field => field.text.includes(term) ? field.weight : 0));
    return total + best;
  }, 0);
}

export function filterRemoteJobs(jobs, { search = '', category = 'all', location = 'all', type = 'all', source = 'all', workplace = 'all' } = {}) {
  const terms = normalizeJobSearchText(search).split(/\s+/).filter(Boolean);
  return jobs.filter(job => {
    if (terms.length && scoreJobSearchRelevance(job, search) === 0) return false;
    if (category !== 'all' && !String(job.category || '').split(' · ').includes(category)) return false;
    if (type !== 'all' && !String(job.jobType || '').toLocaleLowerCase().split(' · ').includes(type)) return false;
    if (source !== 'all' && String(job.source || '').toLocaleLowerCase() !== String(source).toLocaleLowerCase()) return false;
    if (workplace !== 'all' && classifyWorkplace(job).status !== workplace) return false;
    const place = String(job.location || '').toLocaleLowerCase();
    if (location === 'kenya' && !/(kenya|africa|emea|anywhere|worldwide|global)/i.test(place)) return false;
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
