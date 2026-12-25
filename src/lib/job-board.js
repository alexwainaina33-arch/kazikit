export const REMOTIVE_API = 'https://remotive.com/api/remote-jobs';
export const REMOTIVE_SOURCE = 'Remotive';

function cleanText(value) {
  return String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&#39;/gi, "'").replace(/\s+/g, ' ').trim();
}

export function normalizeRemoteJob(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = raw.id == null ? '' : String(raw.id);
  const url = String(raw.url ?? '');
  const title = cleanText(raw.title);
  const company = cleanText(raw.company_name);
  if (!id || !title || !company || !/^https:\/\/remotive\.com\//i.test(url)) return null;
  const date = raw.publication_date ? new Date(raw.publication_date) : null;
  return {
    id,
    source: REMOTIVE_SOURCE,
    title,
    company,
    url,
    category: cleanText(raw.category) || 'Other',
    jobType: cleanText(raw.job_type).replace(/_/g, ' ') || 'Not specified',
    location: cleanText(raw.candidate_required_location) || 'Location not specified',
    salary: cleanText(raw.salary),
    publishedAt: date && !Number.isNaN(date.getTime()) ? date.toISOString() : null,
    description: cleanText(raw.description),
    tags: Array.isArray(raw.tags) ? raw.tags.map(cleanText).filter(Boolean) : [],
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
    const searchable = [job.title, job.company, job.category, job.location, job.description, ...job.tags].join(' ').toLocaleLowerCase();
    if (term && !searchable.includes(term)) return false;
    if (category !== 'all' && job.category !== category) return false;
    if (type !== 'all' && job.jobType.toLocaleLowerCase() !== type) return false;
    const place = job.location.toLocaleLowerCase();
    if (location === 'worldwide' && !/(worldwide|anywhere|global|africa|kenya)/i.test(place)) return false;
    if (location === 'kenya' && !/(kenya|africa|worldwide|anywhere|global)/i.test(place)) return false;
    return true;
  });
}

export function getJobCategories(jobs) {
  return [...new Set(jobs.map(job => job.category).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

export function getJobTypes(jobs) {
  return [...new Set(jobs.map(job => job.jobType).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

export function getJobCacheExpiry(now = Date.now()) {
  return now + 6 * 60 * 60 * 1000;
}
