import { filterRemoteJobs } from './job-board.js';

export function getJobAlertStorageKey(userId) {
  return `kazikit:job-alert:${String(userId || 'guest')}:v1`;
}

export function getJobAlertSeenStorageKey(userId) {
  return `${getJobAlertStorageKey(userId)}:seen`;
}

export function createJobAlert(filters, now = Date.now()) {
  const normalized = {
    search: String(filters?.search || '').trim().slice(0, 100),
    category: String(filters?.category || 'all'),
    location: String(filters?.location || 'kenya'),
    type: String(filters?.type || 'all'),
  };
  return {
    id: `alert-${now}`,
    createdAt: new Date(now).toISOString(),
    filters: normalized,
  };
}

export function getJobAlertMatches(jobs, alert) {
  if (!Array.isArray(jobs) || !alert?.filters) return [];
  return filterRemoteJobs(jobs, alert.filters);
}

export function getNewJobAlertMatches(jobs, alert, seenIds = []) {
  const seen = new Set(Array.isArray(seenIds) ? seenIds : []);
  return getJobAlertMatches(jobs, alert).filter(job => !seen.has(job.id));
}
