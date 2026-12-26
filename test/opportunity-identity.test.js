import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalizeOpportunityUrl,
  createOpportunityIdentity,
  OPPORTUNITY_IDENTITY_CONTRACT,
} from '../src/lib/opportunity-identity.js';

const job = (overrides = {}) => ({
  id: 'jobicy-42', sourceId: '42', source: 'Jobicy',
  title: 'Senior Engineer', company: 'Example Ltd',
  url: 'https://jobicy.com/jobs/42?utm_source=newsletter',
  ...overrides,
});

test('declares provider-scoped identity without automatic cross-source merging', () => {
  assert.equal(OPPORTUNITY_IDENTITY_CONTRACT.scope, 'provider-scoped');
  assert.equal(OPPORTUNITY_IDENTITY_CONTRACT.crossSourceMerge, false);
  assert.equal(OPPORTUNITY_IDENTITY_CONTRACT.requiresHttps, true);
});

test('removes common tracking parameters and fragments from canonical URLs', () => {
  assert.equal(
    canonicalizeOpportunityUrl('https://Example.com/jobs/7/?utm_campaign=spring&ref=mail&team=eng#apply'),
    'https://example.com/jobs/7?team=eng',
  );
});

test('preserves meaningful query parameters and sorts them deterministically', () => {
  assert.equal(
    canonicalizeOpportunityUrl('https://example.com/job?z=2&a=1'),
    'https://example.com/job?a=1&z=2',
  );
});

test('rejects non-HTTPS and malformed URLs', () => {
  assert.equal(canonicalizeOpportunityUrl('http://example.com/job'), '');
  assert.equal(canonicalizeOpportunityUrl('not a URL'), '');
});

test('creates deterministic provider-scoped identity', () => {
  const first = createOpportunityIdentity(job());
  const second = createOpportunityIdentity(job({ url: 'https://jobicy.com/jobs/42?utm_medium=email' }));
  assert.equal(first.opportunityId, 'opp_jobicy:42');
  assert.equal(first.opportunityId, second.opportunityId);
  assert.equal(first.canonicalUrl, 'https://jobicy.com/jobs/42');
});

test('keeps same source IDs separate across providers', () => {
  const a = createOpportunityIdentity(job({ source: 'Jobicy', sourceId: '42' }));
  const b = createOpportunityIdentity(job({ source: 'Remote OK', sourceId: '42' }));
  assert.notEqual(a.opportunityId, b.opportunityId);
});

test('uses canonical URL when a provider has no source ID', () => {
  const result = createOpportunityIdentity(job({ sourceId: '' }));
  assert.equal(result.sourceKey, 'jobicy:url:https://jobicy.com/jobs/42');
});

test('does not overwrite the provider job ID or original URL', () => {
  const original = job();
  const result = createOpportunityIdentity(original);
  assert.equal(result.id, original.id);
  assert.equal(result.url, original.url);
});

test('rejects incomplete or insecure normalized opportunities', () => {
  assert.throws(() => createOpportunityIdentity(job({ source: '' })), /source, title, employer/);
  assert.throws(() => createOpportunityIdentity(job({ title: '' })), /source, title, employer/);
  assert.throws(() => createOpportunityIdentity(job({ company: '' })), /source, title, employer/);
  assert.throws(() => createOpportunityIdentity(job({ url: 'http://jobicy.com/jobs/42' })), /secure application URL/);
});

test('normalizes provider names consistently', () => {
  const result = createOpportunityIdentity(job({ source: ' Remote OK ' }));
  assert.equal(result.sourceKey, 'remote-ok:42');
});
