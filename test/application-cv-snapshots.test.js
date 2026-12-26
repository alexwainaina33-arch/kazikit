import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APPLICATION_CV_SNAPSHOT_LIMITS,
  createApplicationCvSnapshot,
  deleteApplicationCvSnapshot,
  compareApplicationCvSnapshot,
  prepareApplicationCvWorkingCopy,
  readApplicationIntelligence,
  writeApplicationIntelligence,
} from '../src/lib/application-intelligence.js';

const cv = (name = 'Amina Njeri') => ({
  full_name: name,
  job_title: 'Accounts Assistant',
  email: 'amina@example.com',
  website: 'amina.example.com',
  certifications: [{ title: 'Project Management Certificate', issuer: 'Google', year: '2025', link: 'https://credentials.example.com/verify/123' }],
  experience: [{ company: 'Example Ltd', role: 'Accounts Assistant', description: 'Reconciliations and reporting' }],
  education: [{ school: 'College', degree: 'Diploma', year: '2022' }],
  skills: ['Excel', 'QuickBooks'],
  photo: 'data:image/png;base64,large-photo-data',
  user: 'must-not-be-copied',
  id: 'must-not-be-copied',
});

test('application CV snapshots preserve a bounded, versioned CV copy and existing intelligence', () => {
  const original = writeApplicationIntelligence({
    notes: 'Recruiter asked for the updated CV.',
    contact_email: 'hr@example.com',
    job_url: 'https://example.com/role',
    activity: [{ message: 'Application created', at: '2026-12-25T08:00:00.000Z' }],
  });
  const first = createApplicationCvSnapshot(original, cv(), '2026-12-25T09:00:00.000Z', { role: 'Accounts Assistant', company: 'Example Ltd', job_url: 'https://example.com/role' });
  const second = createApplicationCvSnapshot(first, cv('Amina Njeri Updated'), '2026-12-26T09:00:00.000Z', { role: 'Senior Accountant', company: 'Acme Group' });
  const details = readApplicationIntelligence(second);
  assert.equal(details.notes, 'Recruiter asked for the updated CV.');
  assert.equal(details.contact_email, 'hr@example.com');
  assert.equal(details.job_url, 'https://example.com/role');
  assert.deepEqual(details.cv_versions.map(item => item.version), [1, 2]);
  assert.equal(details.cv_versions[0].content.full_name, 'Amina Njeri')
  assert.equal(details.cv_versions[0].content.website, 'amina.example.com')
  assert.equal(details.cv_versions[0].content.certifications[0].link, 'https://credentials.example.com/verify/123');
  assert.equal(details.cv_versions[0].label, 'Accounts Assistant — Example Ltd');
  assert.equal(details.cv_versions[0].job_url, 'https://example.com/role');
  assert.equal(details.cv_versions[1].label, 'Senior Accountant — Acme Group');
  assert.equal(details.cv_versions[1].content.full_name, 'Amina Njeri Updated');
  assert.equal('photo' in details.cv_versions[0].content, false);
  assert.equal('user' in details.cv_versions[0].content, false);
  assert.equal('id' in details.cv_versions[0].content, false);
  assert.match(details.activity.at(-1).message, /CV snapshot v2 saved/);
});

test('application CV snapshots retain only the newest configured versions', () => {
  let notes = '';
  for (let index = 1; index <= APPLICATION_CV_SNAPSHOT_LIMITS.maxVersions + 2; index += 1) {
    notes = createApplicationCvSnapshot(notes, cv(`Candidate ${index}`), `2026-12-${String(index).padStart(2, '0')}T09:00:00.000Z`);
  }
  const versions = readApplicationIntelligence(notes).cv_versions;
  assert.equal(versions.length, APPLICATION_CV_SNAPSHOT_LIMITS.maxVersions);
  assert.deepEqual(versions.map(item => item.content.full_name), Array.from({ length: APPLICATION_CV_SNAPSHOT_LIMITS.maxVersions }, (_, index) => `Candidate ${index + 3}`));
  assert.deepEqual(versions.map(item => item.version), Array.from({ length: APPLICATION_CV_SNAPSHOT_LIMITS.maxVersions }, (_, index) => index + 3));
});

test('application CV snapshots reject missing names and oversized content', () => {
  assert.throws(() => createApplicationCvSnapshot('', { full_name: ' ' }), TypeError);
  assert.throws(() => createApplicationCvSnapshot('', { full_name: 'Candidate', summary: 'x'.repeat(APPLICATION_CV_SNAPSHOT_LIMITS.maxSnapshotChars) }), RangeError);
});

test('CV snapshot metadata survives ordinary application intelligence edits', () => {
  const saved = createApplicationCvSnapshot('', cv(), '2026-12-25T09:00:00.000Z');
  const details = readApplicationIntelligence(saved);
  const updated = writeApplicationIntelligence({ ...details, notes: 'Updated recruiter note' });
  assert.equal(readApplicationIntelligence(updated).cv_versions.length, 1);
  assert.equal(readApplicationIntelligence(updated).cv_versions[0].content.full_name, 'Amina Njeri');
});

test('application CV versions can be opened as safe editable working copies', () => {
  const notes = createApplicationCvSnapshot('', cv(), '2026-12-25T09:00:00.000Z');
  const snapshot = readApplicationIntelligence(notes).cv_versions[0];
  const workingCopy = prepareApplicationCvWorkingCopy(snapshot);
  assert.equal(workingCopy.version, 1);
  assert.equal(workingCopy.content.full_name, 'Amina Njeri');
  assert.equal(workingCopy.content.job_title, 'Accounts Assistant')
  assert.equal(workingCopy.content.website, 'amina.example.com')
  assert.equal(workingCopy.content.certifications[0].link, 'https://credentials.example.com/verify/123');
  assert.equal('photo' in workingCopy.content, false);
  assert.equal('user' in workingCopy.content, false);
  assert.equal('id' in workingCopy.content, false);
  assert.notEqual(workingCopy.content.experience, cv().experience);
});

test('application CV working-copy preparation rejects malformed or oversized snapshots', () => {
  assert.throws(() => prepareApplicationCvWorkingCopy(null), TypeError);
  assert.throws(() => prepareApplicationCvWorkingCopy({ content: { full_name: ' ' } }), TypeError);
  assert.throws(() => prepareApplicationCvWorkingCopy({
    version: 1,
    content: { full_name: 'Candidate', summary: 'x'.repeat(APPLICATION_CV_SNAPSHOT_LIMITS.maxSnapshotChars) },
  }), RangeError);
});

test('CV snapshot comparison reports changed candidate-facing sections and ignores private record metadata', () => {
  const snapshot = readApplicationIntelligence(createApplicationCvSnapshot('', cv(), '2026-12-25T09:00:00.000Z')).cv_versions[0];
  const current = {
    ...cv(),
    skills: ['Excel', 'QuickBooks', 'Payroll'],
    experience: [{ company: 'Example Ltd', role: 'Accounts Assistant', description: 'Updated reconciliations' }],
    id: 'different-record-id',
    user: 'different-user-id',
    photo: 'data:image/png;base64,another-photo',
  };
  const result = compareApplicationCvSnapshot(snapshot, current);
  assert.equal(result.version, 1);
  assert.equal(result.changedCount, 2);
  assert.deepEqual(result.changedFields.map(item => item.field), ['experience', 'skills']);
  assert.deepEqual(result.changedFields.map(item => item.label), ['Work experience', 'Skills']);
});

test('CV snapshot comparison detects no changes and rejects invalid inputs', () => {
  const snapshot = readApplicationIntelligence(createApplicationCvSnapshot('', cv(), '2026-12-25T09:00:00.000Z')).cv_versions[0];
  assert.deepEqual(compareApplicationCvSnapshot(snapshot, cv()).changedFields, []);
  assert.throws(() => compareApplicationCvSnapshot(null, cv()), TypeError);
  assert.throws(() => compareApplicationCvSnapshot(snapshot, null), TypeError);
});


test('named job-linked snapshots retain role, employer and source URL metadata', () => {
  const notes = createApplicationCvSnapshot('', cv(), '2026-12-25T09:00:00.000Z', {
    role: 'Finance Officer',
    company: 'Northwind Ltd',
    job_url: 'https://example.com/jobs/finance-officer',
  });
  const snapshot = readApplicationIntelligence(notes).cv_versions[0];
  assert.equal(snapshot.label, 'Finance Officer — Northwind Ltd');
  assert.equal(snapshot.role, 'Finance Officer');
  assert.equal(snapshot.company, 'Northwind Ltd');
  assert.equal(snapshot.job_url, 'https://example.com/jobs/finance-officer');
});

test('CV snapshot deletion removes only the selected version and logs the action', () => {
  let notes = createApplicationCvSnapshot('', cv('Version One'), '2026-12-25T09:00:00.000Z');
  notes = createApplicationCvSnapshot(notes, cv('Version Two'), '2026-12-26T09:00:00.000Z');
  notes = createApplicationCvSnapshot(notes, cv('Version Three'), '2026-12-27T09:00:00.000Z');
  const updated = deleteApplicationCvSnapshot(notes, 2, '2026-12-28T09:00:00.000Z');
  const details = readApplicationIntelligence(updated);
  assert.deepEqual(details.cv_versions.map(item => item.version), [1, 3]);
  assert.deepEqual(details.cv_versions.map(item => item.content.full_name), ['Version One', 'Version Three']);
  assert.match(details.activity.at(-1).message, /CV snapshot v2 deleted/);
  assert.throws(() => deleteApplicationCvSnapshot(updated, 2), TypeError);
  assert.throws(() => deleteApplicationCvSnapshot(updated, 0), TypeError);
});
