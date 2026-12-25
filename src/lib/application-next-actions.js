import { readApplicationIntelligence } from './application-intelligence.js';

const CLOSED = new Set(['offer', 'rejected', 'ghosted']);

function validDate(value) {
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(value || '')) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function dayDifference(from, to) {
  return Math.round((Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / 86400000);
}

/**
 * Produces explainable next steps from recorded application facts only.
 * It never predicts employer behaviour or changes a user's records.
 */
export function getApplicationNextBestActions(applications = [], today = new Date().toISOString().slice(0, 10)) {
  if (!validDate(today)) return [];
  const actions = [];

  for (const app of applications) {
    if (!app?.id || CLOSED.has(app.status)) continue;
    const intelligence = readApplicationIntelligence(app.notes);
    const due = intelligence.follow_up_date;
    const nextAction = String(app.next_action || '').trim();
    const appliedDate = String(app.applied_date || '');

    if (validDate(due)) {
      const daysUntil = dayDifference(today, due);
      const overdueDays = Math.max(0, -daysUntil);
      actions.push({
        id: app.id,
        type: daysUntil < 0 ? 'overdue' : daysUntil === 0 ? 'due_today' : 'scheduled',
        priority: daysUntil < 0 ? 1 : daysUntil === 0 ? 2 : 4,
        title: daysUntil < 0 ? 'Follow up on an overdue task' : daysUntil === 0 ? 'Follow up today' : 'Prepare for scheduled follow-up',
        action: nextAction || 'Check application status',
        reason: daysUntil < 0 ? `Follow-up is ${overdueDays} day${overdueDays === 1 ? '' : 's'} overdue.` : daysUntil === 0 ? 'Your recorded follow-up date is today.' : `Your recorded follow-up is in ${daysUntil} days.`,
        daysUntil,
        company: app.company || 'Unknown employer',
        role: app.role || 'Unspecified role',
        status: app.status,
      });
      continue;
    }

    if (app.status === 'interview' && !nextAction) {
      actions.push({
        id: app.id, type: 'interview_prep', priority: 3,
        title: 'Prepare for your interview',
        action: 'Open Interview Studio',
        reason: 'This application is at Interview stage and has no next action recorded.',
        company: app.company || 'Unknown employer', role: app.role || 'Unspecified role', status: app.status,
      });
      continue;
    }

    if (app.status === 'applied' && validDate(appliedDate)) {
      const waitingDays = dayDifference(appliedDate, today);
      if (waitingDays >= 14 && !nextAction) {
        actions.push({
          id: app.id, type: 'stale', priority: 3,
          title: 'Check application status',
          action: 'Record a follow-up',
          reason: `Marked Applied for ${waitingDays} days with no next action or follow-up date recorded.`,
          waitingDays,
          company: app.company || 'Unknown employer', role: app.role || 'Unspecified role', status: app.status,
        });
        continue;
      }
    }

    if (!nextAction) {
      actions.push({
        id: app.id, type: 'missing_action', priority: 5,
        title: 'Choose the next step',
        action: 'Add a next action',
        reason: 'No next action or scheduled follow-up is recorded for this active application.',
        company: app.company || 'Unknown employer', role: app.role || 'Unspecified role', status: app.status,
      });
    }
  }

  return actions.sort((a, b) => a.priority - b.priority
    || (a.daysUntil ?? Number.MAX_SAFE_INTEGER) - (b.daysUntil ?? Number.MAX_SAFE_INTEGER)
    || String(a.company).localeCompare(String(b.company)));
}
