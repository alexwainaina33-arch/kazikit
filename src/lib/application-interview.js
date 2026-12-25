import { createInterviewJobPrefill } from './interview-prefill.js';
import { readApplicationIntelligence } from './application-intelligence.js';

export function createApplicationInterviewPrefill(application) {
  if (!application || typeof application !== 'object') return null;
  const title = String(application.role ?? '').trim();
  const company = String(application.company ?? '').trim();
  if (!title) return null;
  const intelligence = readApplicationIntelligence(application.notes);
  return createInterviewJobPrefill({
    title,
    company,
    description: typeof application.job_description === 'string' && application.job_description ? application.job_description : intelligence.job_description,
    url: typeof application.job_url === 'string' && application.job_url ? application.job_url : intelligence.job_url,
    source: intelligence.job_source || 'KaziKit Applications',
    applicationId: String(application.id ?? ''),
  });
}
