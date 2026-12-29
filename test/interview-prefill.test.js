import test from 'node:test';
import assert from 'node:assert/strict';
import { createInterviewJobPrefill, parseInterviewJobPrefill } from '../src/lib/interview-prefill.js';

test('creates a bounded prefill from a real job listing', () => {
  assert.deepEqual(createInterviewJobPrefill({
    title: 'Finance Officer', company: 'Example Ltd',
    description: 'Prepare monthly reports.', source: 'Himalayas',
    url: 'https://example.com/jobs/1',
  }), {
    title: 'Finance Officer', company: 'Example Ltd',
    description: 'Prepare monthly reports.', source: 'Himalayas',
    url: 'https://example.com/jobs/1',
  });
});

test('rejects empty and malformed payloads', () => {
  assert.equal(createInterviewJobPrefill(null), null);
  assert.equal(createInterviewJobPrefill({ title: '', description: '' }), null);
  assert.equal(parseInterviewJobPrefill('{broken'), null);
  assert.equal(parseInterviewJobPrefill('null'), null);
});

test('trims and bounds untrusted provider text', () => {
  const result = createInterviewJobPrefill({
    title: '  Analyst  ', company: '  Example ',
    description: 'x'.repeat(40000), source: 's'.repeat(200),
    url: 'u'.repeat(3000),
  });
  assert.equal(result.title, 'Analyst');
  assert.equal(result.company, 'Example');
  assert.equal(result.description.length, 30000);
  assert.equal(result.source.length, 100);
  assert.equal(result.url.length, 2000);
});

test('parses a valid serialized job payload', () => {
  assert.equal(parseInterviewJobPrefill(JSON.stringify({ title: 'Accountant', description: 'Role details' })).title, 'Accountant');
});


test('interview prefill preserves a bounded application reference', async () => {
  const { createInterviewJobPrefill, parseInterviewJobPrefill } = await import('../src/lib/interview-prefill.js');
  const value = createInterviewJobPrefill({ title: 'Accountant', applicationId: 'app_123' });
  assert.equal(value.applicationId, 'app_123');
  assert.equal(parseInterviewJobPrefill(JSON.stringify(value)).applicationId, 'app_123');
  assert.equal(createInterviewJobPrefill({ title: 'Accountant', applicationId: 'x'.repeat(300) }).applicationId.length, 200);
});
