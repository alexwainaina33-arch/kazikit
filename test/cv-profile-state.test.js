import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeCvProfile } from '../src/lib/cv-profile-state.js'

const defaults = {
  full_name: '',
  experience: [],
  education: [],
  skills: [],
  sectionOrder: ['summary', 'experience'],
  hiddenSections: [],
}

test('restores a saved CV when there is no application working copy', () => {
  const result = mergeCvProfile({
    full_name: 'Amina Njeri',
    experience: [{ company: 'ABC', role: 'Accountant' }],
    skills: ['Excel'],
  }, null, defaults)
  assert.equal(result.full_name, 'Amina Njeri')
  assert.deepEqual(result.skills, ['Excel'])
  assert.deepEqual(result.experience, [{ company: 'ABC', role: 'Accountant' }])
})

test('applies an application working copy while retaining saved fields it does not override', () => {
  const result = mergeCvProfile({
    full_name: 'Amina Njeri',
    email: 'amina@example.com',
    skills: ['Excel', 'Payroll'],
  }, {
    job_title: 'Finance Officer',
    experience: [{ company: 'New role', role: 'Analyst' }],
  }, defaults)
  assert.equal(result.full_name, 'Amina Njeri')
  assert.equal(result.email, 'amina@example.com')
  assert.equal(result.job_title, 'Finance Officer')
  assert.deepEqual(result.experience, [{ company: 'New role', role: 'Analyst' }])
  assert.deepEqual(result.skills, ['Excel', 'Payroll'])
})

test('preserves intentional empty arrays in a working copy', () => {
  const result = mergeCvProfile({
    skills: ['Excel'],
    hiddenSections: ['referees'],
  }, {
    skills: [],
    hiddenSections: [],
  }, defaults)
  assert.deepEqual(result.skills, [])
  assert.deepEqual(result.hiddenSections, [])
})

test('restores default section order when a malformed profile has no order', () => {
  const result = mergeCvProfile({ sectionOrder: [] }, null, defaults)
  assert.deepEqual(result.sectionOrder, ['summary', 'experience'])
})

test('repairs malformed saved section order without dropping recognised sections', () => {
  const result = mergeCvProfile({
    sectionOrder: ['experience', 'unknown', 'experience'],
  }, null, defaults)
  assert.deepEqual(result.sectionOrder, ['experience', 'summary'])
})

test('moves CV sections up and down without mutating the original order', async () => {
  const { moveCvSection } = await import('../src/lib/cv-profile-state.js')
  const order = ['summary', 'experience', 'skills']
  assert.deepEqual(moveCvSection(order, 2, -1), ['summary', 'skills', 'experience'])
  assert.deepEqual(order, ['summary', 'experience', 'skills'])
  assert.deepEqual(moveCvSection(order, 0, -1), order)
  assert.deepEqual(moveCvSection(order, 2, 1), order)
})


test('sanitizes malformed nested records and duplicate or non-string skills', () => {
  const result = mergeCvProfile({
    experience: [null, 'not an object', { company: 'Valid employer' }],
    education: [false, { school: 'Valid school' }],
    skills: [' Excel ', null, 'excel', 42, 'Payroll'],
  }, null, defaults)
  assert.deepEqual(result.experience, [{ company: 'Valid employer' }])
  assert.deepEqual(result.education, [{ school: 'Valid school' }])
  assert.deepEqual(result.skills, ['Excel', 'Payroll'])
})

test('repairs invalid template, accent colour, photo and contact field types', () => {
  const result = mergeCvProfile({
    template: 'unknown',
    accentColor: 'url(javascript:alert(1))',
    photo: { data: 'not a data URL' },
    full_name: null,
    email: 123,
  }, null, { ...defaults, template: 'modern', accentColor: null, photo: null })
  assert.equal(result.template, 'modern')
  assert.equal(result.accentColor, null)
  assert.equal(result.photo, null)
  assert.equal(result.full_name, '')
  assert.equal(result.email, '')
})

test('removes invalid and duplicate hidden section identifiers', () => {
  const result = mergeCvProfile({
    hiddenSections: ['referees', 'unknown', 'referees', null],
  }, null, { ...defaults, sectionOrder: ['summary', 'experience', 'education', 'skills', 'certifications', 'languages', 'achievements', 'referees'] })
  assert.deepEqual(result.hiddenSections, ['referees'])
})


test('rejects SVG and non-data photo payloads during profile restoration', () => {
  const svg = mergeCvProfile({ photo: 'data:image/svg+xml;base64,PHN2Zz4=' }, null, defaults)
  const remote = mergeCvProfile({ photo: 'https://example.com/photo.jpg' }, null, defaults)
  assert.equal(svg.photo, null)
  assert.equal(remote.photo, null)
})


test('normalizes malformed nested CV field values before rendering', () => {
  const result = mergeCvProfile({
    experience: [{ company: { name: 'Injected object' }, role: 42, duration: null }],
  }, null, defaults)
  assert.deepEqual(result.experience, [{ company: '', role: '42', duration: '' }])
})
