import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readApplicationIntelligence, writeApplicationIntelligence, saveApplicationCoverLetter,
  addApplicationActivity, getFollowUpState, getFollowUpQueue, completeApplicationFollowUp, recordInterviewPractice,
} from '../src/lib/application-intelligence.js';

test('legacy plain-text notes remain readable and are preserved when upgraded', () => {
  const legacy = readApplicationIntelligence('Recruiter said to email next week.');
  assert.equal(legacy.notes, 'Recruiter said to email next week.');
  assert.deepEqual(legacy.activity, []);
  assert.equal(legacy.job_url, '');
  assert.equal(legacy.job_description, '');
  assert.equal(legacy.job_source, '');
  const stored = writeApplicationIntelligence({ ...legacy, contact_email: 'hr@example.com' });
  assert.deepEqual(readApplicationIntelligence(stored), { ...legacy, contact_email: 'hr@example.com' });
});

test('metadata round-trips and rejects malformed dates or invalid activity entries', () => {
  const stored = writeApplicationIntelligence({
    notes: 'Interview moved to Friday',
    contact_email: ' hr@example.com ',
    follow_up_date: '2026-12-29',
    activity: [{ message: 'Interview scheduled', at: '2026-12-25T08:00:00.000Z' }, null],
    job_url: 'https://jobicy.com/jobs/123',
    job_description: 'Prepare monthly reports and reconciliations.',
    job_source: 'Jobicy',
    opportunity_id: 'opp_jobicy:123',
    canonical_job_url: 'https://jobicy.com/jobs/123',
  });
  assert.deepEqual(readApplicationIntelligence(stored), {
    notes: 'Interview moved to Friday',
    contact_email: 'hr@example.com',
    follow_up_date: '2026-12-29',
    activity: [{ message: 'Interview scheduled', at: '2026-12-25T08:00:00.000Z' }],
    job_url: 'https://jobicy.com/jobs/123',
    job_description: 'Prepare monthly reports and reconciliations.',
    job_source: 'Jobicy',
    opportunity_id: 'opp_jobicy:123',
    canonical_job_url: 'https://jobicy.com/jobs/123',
    cv_versions: [],
  });
  assert.equal(readApplicationIntelligence('[[KAZIKIT_INTELLIGENCE_V1]]\n{broken').notes, '[[KAZIKIT_INTELLIGENCE_V1]]\n{broken');
});

test('activity is timestamped, appended, and capped to the newest 100 entries', () => {
  let stored = writeApplicationIntelligence({ notes: 'Keep these notes', activity: [] });
  stored = addApplicationActivity(stored, 'Application created', '2026-12-25T08:00:00.000Z');
  stored = addApplicationActivity(stored, 'Interview booked', '2026-12-26T08:00:00.000Z');
  const parsed = readApplicationIntelligence(stored);
  assert.equal(parsed.notes, 'Keep these notes');
  assert.deepEqual(parsed.activity.map(item => item.message), ['Application created', 'Interview booked']);
  for (let i = 0; i < 105; i += 1) stored = addApplicationActivity(stored, `Event ${i}`, `2026-12-27T08:00:${String(i % 60).padStart(2, '0')}.000Z`);
  assert.equal(readApplicationIntelligence(stored).activity.length, 100);
  assert.equal(readApplicationIntelligence(stored).activity.at(-1).message, 'Event 104');
});

test('follow-up states distinguish overdue, today, next seven days and later', () => {
  assert.equal(getFollowUpState('', '2026-12-25'), 'unscheduled');
  assert.equal(getFollowUpState('2026-12-24', '2026-12-25'), 'overdue');
  assert.equal(getFollowUpState('2026-12-25', '2026-12-25'), 'today');
  assert.equal(getFollowUpState('2026-12-31', '2026-12-25'), 'upcoming');
  assert.equal(getFollowUpState('2027-01-05', '2026-12-25'), 'scheduled');
  assert.equal(getFollowUpState('bad-date', '2026-12-25'), 'unscheduled');
  assert.equal(getFollowUpState('2026-02-30', '2026-02-25'), 'unscheduled');
  assert.equal(getFollowUpState('2027-01-01', '2026-12-25'), 'upcoming');
});

test('follow-up queue orders due dates and excludes closed outcomes', () => {
  const apps = [
    { id: 'later', status: 'applied', notes: writeApplicationIntelligence({ follow_up_date: '2026-12-30' }) },
    { id: 'closed', status: 'rejected', notes: writeApplicationIntelligence({ follow_up_date: '2026-12-24' }) },
    { id: 'earlier', status: 'interview', notes: writeApplicationIntelligence({ follow_up_date: '2026-12-24' }) },
    { id: 'none', status: 'applied', notes: 'Old note' },
  ];
  assert.deepEqual(getFollowUpQueue(apps, '2026-12-25').map(app => app.id), ['earlier', 'later']);
});

test('completing a follow-up clears its due date and next action while preserving notes and logging activity', () => {
  const original = writeApplicationIntelligence({
    notes: 'Recruiter asked for a portfolio link.',
    contact_email: 'hr@example.com',
    follow_up_date: '2026-12-25',
    activity: [{ message: 'Application created', at: '2026-12-20T09:00:00.000Z' }],
  });
  const result = completeApplicationFollowUp(original, 'Email recruiter with portfolio', '2026-12-25T10:00:00.000Z');
  const details = readApplicationIntelligence(result.notes);
  assert.equal(result.next_action, '');
  assert.equal(details.notes, 'Recruiter asked for a portfolio link.');
  assert.equal(details.contact_email, 'hr@example.com');
  assert.equal(details.follow_up_date, '');
  assert.deepEqual(details.activity.map(item => item.message), [
    'Application created',
    'Completed follow-up: Email recruiter with portfolio',
  ]);
});

test('completion handles a missing action with a safe default', () => {
  const result = completeApplicationFollowUp('Plain text note', '');
  assert.equal(result.next_action, '');
  assert.equal(readApplicationIntelligence(result.notes).activity.at(-1).message, 'Completed follow-up: Scheduled follow-up');
});


test('quick follow-up scheduling sets a due date and preserves existing intelligence', async () => {
  const { scheduleApplicationFollowUp } = await import('../src/lib/application-intelligence.js');
  const original = writeApplicationIntelligence({
    notes: 'Recruiter requested patience.',
    contact_email: 'hr@example.com',
    activity: [{ message: 'Application created', at: '2026-12-20T09:00:00.000Z' }],
  });
  const result = scheduleApplicationFollowUp(original, 'Email HR for an update', 7, '2026-12-25', '2026-12-25T10:00:00.000Z');
  const details = readApplicationIntelligence(result.notes);
  assert.equal(result.next_action, 'Email HR for an update');
  assert.equal(details.follow_up_date, '2027-01-01');
  assert.equal(details.notes, 'Recruiter requested patience.');
  assert.equal(details.contact_email, 'hr@example.com');
  assert.deepEqual(details.activity.map(item => item.message), [
    'Application created',
    'Follow-up scheduled for 2027-01-01: Email HR for an update',
  ]);
});

test('quick follow-up scheduling handles leap day and rejects unsafe intervals or dates', async () => {
  const { scheduleApplicationFollowUp } = await import('../src/lib/application-intelligence.js');
  const result = scheduleApplicationFollowUp('', '', 1, '2028-02-28', '2028-02-28T10:00:00.000Z');
  assert.equal(readApplicationIntelligence(result.notes).follow_up_date, '2028-02-29');
  assert.equal(result.next_action, 'Check application status');
  assert.throws(() => scheduleApplicationFollowUp('', 'Check', 0, '2026-12-25'), RangeError);
  assert.throws(() => scheduleApplicationFollowUp('', 'Check', 91, '2026-12-25'), RangeError);
  assert.throws(() => scheduleApplicationFollowUp('', 'Check', 7, '2026-02-30'), RangeError);
});


test('linked job context survives follow-up updates and is bounded on read', () => {
  const original = writeApplicationIntelligence({
    notes: 'Recruiter requested a portfolio.',
    job_url: 'https://remoteok.com/remote-jobs/123',
    job_description: 'A'.repeat(31000),
    job_source: 'Remote OK',
  });
  const details = readApplicationIntelligence(original);
  assert.equal(details.job_url, 'https://remoteok.com/remote-jobs/123');
  assert.equal(details.job_description.length, 30000);
  assert.equal(details.job_source, 'Remote OK');
  const updated = addApplicationActivity(original, 'Recruiter replied', '2026-12-26T10:00:00.000Z');
  assert.equal(readApplicationIntelligence(updated).job_description.length, 30000);
});


test('interview practice summary is added to application history without exposing answers', () => {
  const original = writeApplicationIntelligence({ notes: 'Keep recruiter notes.', job_url: 'https://example.com/job', job_source: 'Jobicy' });
  const updated = recordInterviewPractice(original, { role: 'Accountant', company: 'Example Ltd', attempted: 3, total: 8, averageScore: 62.4 }, '2026-12-25T12:00:00.000Z');
  const details = readApplicationIntelligence(updated);
  assert.equal(details.notes, 'Keep recruiter notes.');
  assert.equal(details.job_url, 'https://example.com/job');
  assert.match(details.activity[0].message, /Accountant at Example Ltd/);
  assert.match(details.activity[0].message, /3\/8 questions attempted/);
  assert.match(details.activity[0].message, /62% average answer structure completeness/);
  assert.doesNotMatch(details.activity[0].message, /secret answer text/);
});


test('saving a cover letter stores content and logs the event while preserving job context', () => {
  const original = writeApplicationIntelligence({ notes: 'Recruiter notes', job_url: 'https://example.com/job', job_source: 'Jobicy', contact_email: 'hr@example.com' });
  const saved = saveApplicationCoverLetter(original, 'Dear Hiring Manager,\\nI am applying.', '2026-12-25T12:00:00.000Z');
  const details = readApplicationIntelligence(saved);
  assert.equal(details.cover_letter, 'Dear Hiring Manager,\\nI am applying.');
  assert.equal(details.cover_letter_saved_at, '2026-12-25T12:00:00.000Z');
  assert.equal(details.notes, 'Recruiter notes');
  assert.equal(details.job_url, 'https://example.com/job');
  assert.equal(details.contact_email, 'hr@example.com');
  assert.equal(details.activity.at(-1).message, 'Cover letter saved to this application');
  assert.throws(() => saveApplicationCoverLetter(original, ''), TypeError);
  assert.throws(() => saveApplicationCoverLetter(original, 'x'.repeat(20001)), RangeError);
});
