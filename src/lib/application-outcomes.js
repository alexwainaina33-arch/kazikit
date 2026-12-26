import { addApplicationActivity, readApplicationIntelligence } from './application-intelligence.js';

export const APPLICATION_OUTCOMES = [
  { value: 'interview_scheduled', label: 'Interview scheduled' },
  { value: 'interview_completed', label: 'Interview completed' },
  { value: 'employer_response', label: 'Employer replied' },
  { value: 'assessment_received', label: 'Assessment received' },
  { value: 'offer_received', label: 'Offer received' },
  { value: 'offer_accepted', label: 'Offer accepted' },
  { value: 'offer_declined', label: 'Offer declined' },
  { value: 'application_withdrawn', label: 'Application withdrawn' },
  { value: 'no_response_closed', label: 'Closed after no response' },
];

const LABELS = new Map(APPLICATION_OUTCOMES.map(item => [item.value, item.label]));

export function recordApplicationOutcome(rawNotes, outcome, detail = '', at = new Date().toISOString()) {
  const label = LABELS.get(outcome);
  if (!label) throw new TypeError('Choose a valid application outcome');
  const note = String(detail ?? '').trim();
  if (note.length > 500) throw new RangeError('Outcome note must be 500 characters or fewer');
  const message = `Outcome recorded: ${label}${note ? ` — ${note}` : ''}`;
  return addApplicationActivity(rawNotes, message, at);
}

export function getApplicationOutcomeInsights(applications = []) {
  const totals = Object.fromEntries(APPLICATION_OUTCOMES.map(item => [item.value, 0]));
  const applicationsWithOutcomes = new Set();
  let totalEvents = 0;
  for (const app of applications) {
    const activity = readApplicationIntelligence(app?.notes).activity;
    for (const event of activity) {
      if (typeof event.message !== 'string' || !event.message.startsWith('Outcome recorded: ')) continue;
      const match = APPLICATION_OUTCOMES.find(item => event.message === `Outcome recorded: ${item.label}` || event.message.startsWith(`Outcome recorded: ${item.label} — `));
      if (!match) continue;
      totals[match.value] += 1;
      totalEvents += 1;
      applicationsWithOutcomes.add(app.id || app);
    }
  }
  return { ...totals, totalEvents, applicationsWithOutcomes: applicationsWithOutcomes.size };
}
