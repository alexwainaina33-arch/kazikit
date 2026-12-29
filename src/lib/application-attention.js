import { readApplicationIntelligence } from './application-intelligence.js';

const TERMINAL = new Set(['offer', 'rejected', 'ghosted']);

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

export function getStaleApplications(applications = [], today = new Date().toISOString().slice(0, 10), thresholdDays = 14) {
  if (!validDate(today) || !Number.isFinite(thresholdDays) || thresholdDays < 1) return [];
  const todayTime = Date.parse(`${today}T00:00:00.000Z`);
  return applications.map(app => {
    const appliedDate = String(app.applied_date || '');
    if (!validDate(appliedDate)) return null;
    const intelligence = readApplicationIntelligence(app.notes);
    const daysWaiting = Math.floor((todayTime - Date.parse(`${appliedDate}T00:00:00.000Z`)) / 86400000);
    return { ...app, daysWaiting, intelligence };
  }).filter(app => app
    && app.status === 'applied'
    && !TERMINAL.has(app.status)
    && app.daysWaiting >= thresholdDays
    && !String(app.next_action || '').trim()
    && !app.intelligence.follow_up_date)
    .sort((a, b) => b.daysWaiting - a.daysWaiting);
}
