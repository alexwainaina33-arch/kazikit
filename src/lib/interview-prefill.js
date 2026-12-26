export function createInterviewJobPrefill(job) {
  if (!job || typeof job !== 'object') return null;
  const text = value => typeof value === 'string' ? value.trim() : '';
  const title = text(job.title);
  const company = text(job.company);
  const description = text(job.description);
  if (!title && !description) return null;
  return {
    title: title.slice(0, 200),
    company: company.slice(0, 200),
    description: description.slice(0, 30000),
    url: text(job.url).slice(0, 2000),
    source: text(job.source).slice(0, 100),
    ...(text(job.applicationId) ? { applicationId: text(job.applicationId).slice(0, 200) } : {}),
  };
}

export function parseInterviewJobPrefill(raw) {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    return createInterviewJobPrefill(JSON.parse(raw));
  } catch {
    return null;
  }
}
