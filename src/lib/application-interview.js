import { createInterviewJobPrefill } from './interview-prefill.js';

export function createApplicationInterviewPrefill(application) {
  if (!application || typeof application !== 'object') return null;
  const title = String(application.role ?? '').trim();
  const company = String(application.company ?? '').trim();
  if (!title) return null;
  return createInterviewJobPrefill({
    title,
    company,
    description: typeof application.job_description === 'string' ? application.job_description : '',
    url: typeof application.job_url === 'string' ? application.job_url : '',
    source: 'KaziKit Applications',
  });
}
