const PREFIX = '[[KAZIKIT_INTELLIGENCE_V1]]\n';
const TERMINAL = new Set(['offer', 'rejected', 'ghosted']);
const isISODate = value => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};
const localToday = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

export function readApplicationIntelligence(raw = '') {
  const value = String(raw ?? '');
  if (!value.startsWith(PREFIX)) {
    return { notes: value, contact_email: '', follow_up_date: '', activity: [], job_url: '', job_description: '', job_source: '' };
  }
  try {
    const parsed = JSON.parse(value.slice(PREFIX.length));
    return {
      notes: typeof parsed.notes === 'string' ? parsed.notes : '',
      contact_email: typeof parsed.contact_email === 'string' ? parsed.contact_email : '',
      follow_up_date: /^\d{4}-\d{2}-\d{2}$/.test(parsed.follow_up_date || '') ? parsed.follow_up_date : '',
      job_url: typeof parsed.job_url === 'string' ? parsed.job_url.slice(0, 2000) : '',
      job_description: typeof parsed.job_description === 'string' ? parsed.job_description.slice(0, 30000) : '',
      job_source: typeof parsed.job_source === 'string' ? parsed.job_source.slice(0, 100) : '',
      ...(typeof parsed.cover_letter === 'string' ? { cover_letter: parsed.cover_letter.slice(0, 20000) } : {}),
      ...(typeof parsed.cover_letter_saved_at === 'string' ? { cover_letter_saved_at: parsed.cover_letter_saved_at.slice(0, 40) } : {}),
      activity: Array.isArray(parsed.activity)
        ? parsed.activity.filter(item => item && typeof item.message === 'string' && typeof item.at === 'string')
            .slice(-100)
        : [],
    };
  } catch {
    return { notes: value, contact_email: '', follow_up_date: '', activity: [] };
  }
}

export function writeApplicationIntelligence(value = {}) {
  const clean = {
    notes: String(value.notes ?? ''),
    contact_email: String(value.contact_email ?? '').trim(),
    follow_up_date: /^\d{4}-\d{2}-\d{2}$/.test(value.follow_up_date || '') ? value.follow_up_date : '',
    activity: Array.isArray(value.activity) ? value.activity.slice(-100) : [],
    job_url: String(value.job_url ?? '').slice(0, 2000),
    job_description: String(value.job_description ?? '').slice(0, 30000),
    job_source: String(value.job_source ?? '').slice(0, 100),
    ...(typeof value.cover_letter === 'string' && value.cover_letter ? { cover_letter: value.cover_letter.slice(0, 20000) } : {}),
    ...(typeof value.cover_letter_saved_at === 'string' && value.cover_letter_saved_at ? { cover_letter_saved_at: value.cover_letter_saved_at.slice(0, 40) } : {}),
  };
  return PREFIX + JSON.stringify(clean);
}

export function addApplicationActivity(raw, message, at = new Date().toISOString()) {
  const current = readApplicationIntelligence(raw);
  const entry = String(message ?? '').trim();
  if (!entry) return writeApplicationIntelligence(current);
  return writeApplicationIntelligence({
    ...current,
    activity: [...current.activity, { message: entry, at }].slice(-100),
  });
}

export function getFollowUpState(date, today = localToday()) {
  if (!isISODate(date) || !isISODate(today)) return 'unscheduled';
  if (date < today) return 'overdue';
  if (date === today) return 'today';
  const nextWeek = new Date(`${today}T00:00:00Z`);
  nextWeek.setUTCDate(nextWeek.getUTCDate() + 7);
  return date <= nextWeek.toISOString().slice(0, 10) ? 'upcoming' : 'scheduled';
}

export function getFollowUpQueue(applications = [], today = localToday()) {
  return applications.map(app => {
    const details = readApplicationIntelligence(app.notes);
    return { ...app, intelligence: details, followUpState: getFollowUpState(details.follow_up_date, today) };
  }).filter(app => !TERMINAL.has(app.status) && app.intelligence.follow_up_date)
    .sort((a, b) => a.intelligence.follow_up_date.localeCompare(b.intelligence.follow_up_date));
}

export function scheduleApplicationFollowUp(rawNotes, nextAction = 'Check application status', days = 7, today = localToday(), at = new Date().toISOString()) {
  if (!isISODate(today) || !Number.isInteger(days) || days < 1 || days > 90) {
    throw new RangeError('A valid date and follow-up interval from 1 to 90 days are required');
  }
  const due = new Date(`${today}T00:00:00.000Z`);
  due.setUTCDate(due.getUTCDate() + days);
  const follow_up_date = due.toISOString().slice(0, 10);
  const action = String(nextAction ?? '').trim() || 'Check application status';
  const current = readApplicationIntelligence(rawNotes);
  const notes = addApplicationActivity(
    writeApplicationIntelligence({ ...current, follow_up_date }),
    `Follow-up scheduled for ${follow_up_date}: ${action}`,
    at,
  );
  return { notes, next_action: action };
}

export function completeApplicationFollowUp(rawNotes, nextAction, at = new Date().toISOString()) {
  const current = readApplicationIntelligence(rawNotes);
  const action = String(nextAction ?? '').trim() || 'Scheduled follow-up';
  const notes = addApplicationActivity(
    writeApplicationIntelligence({ ...current, follow_up_date: '' }),
    `Completed follow-up: ${action}`,
    at,
  );
  return { notes, next_action: '' };
}


export function recordInterviewPractice(rawNotes, summary, at = new Date().toISOString()) {
  const role = String(summary?.role ?? '').trim().slice(0, 200) || 'Target role';
  const company = String(summary?.company ?? '').trim().slice(0, 200);
  const attempted = Number.isInteger(summary?.attempted) ? Math.max(0, summary.attempted) : 0;
  const total = Number.isInteger(summary?.total) ? Math.max(0, summary.total) : 0;
  const average = Number.isFinite(summary?.averageScore) ? Math.max(0, Math.min(100, Math.round(summary.averageScore))) : 0;
  const label = company ? `${role} at ${company}` : role;
  return addApplicationActivity(rawNotes, `Interview practice saved: ${label} · ${attempted}/${total} questions attempted · ${average}% average answer structure completeness`, at);
}

export function saveApplicationCoverLetter(rawNotes, letter, at = new Date().toISOString()) {
  const content = String(letter ?? '').trim();
  if (!content) throw new TypeError('A non-empty cover letter is required');
  if (content.length > 20000) throw new RangeError('Cover letter exceeds the 20,000 character limit');
  const current = readApplicationIntelligence(rawNotes);
  const updated = writeApplicationIntelligence({ ...current, cover_letter: content, cover_letter_saved_at: at });
  return addApplicationActivity(updated, 'Cover letter saved to this application', at);
}
