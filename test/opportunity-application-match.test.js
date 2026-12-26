import test from 'node:test';
import assert from 'node:assert/strict';
import { writeApplicationIntelligence } from '../src/lib/application-intelligence.js';
import { findExistingOpportunityApplication, matchesOpportunityApplication } from '../src/lib/opportunity-application-match.js';

const opportunity = (overrides = {}) => ({
  opportunityId: 'opp_jobicy:42',
  canonicalUrl: 'https://jobicy.com/jobs/42',
  url: 'https://jobicy.com/jobs/42?utm_source=email',
  title: 'Senior Engineer',
  company: 'Example Ltd',
  ...overrides,
});
const application = (overrides = {}) => ({
  id: 'app_1',
  company: 'Example Ltd',
  role: 'Senior Engineer',
  notes: writeApplicationIntelligence({
    opportunity_id: 'opp_jobicy:42',
    canonical_job_url: 'https://jobicy.com/jobs/42',
    job_url: 'https://jobicy.com/jobs/42?utm_source=feed',
  }),
  ...overrides,
});

test('matches a tracked application by stable provider opportunity identity', () => {
  assert.equal(matchesOpportunityApplication(application(), opportunity()), true);
});

test('uses canonical URL when the stored application predates opportunity IDs', () => {
  const legacy = application({ notes: writeApplicationIntelligence({ job_url: 'https://jobicy.com/jobs/42?utm_medium=email' }) });
  assert.equal(matchesOpportunityApplication(legacy, opportunity()), true);
});

test('does not confuse two different openings with the same title and employer', () => {
  const other = application({
    notes: writeApplicationIntelligence({
      opportunity_id: 'opp_jobicy:99',
      canonical_job_url: 'https://jobicy.com/jobs/99',
    }),
  });
  assert.equal(matchesOpportunityApplication(other, opportunity()), false);
});

test('does not match a manually logged role without a source URL', () => {
  const manual = application({ notes: 'Applied through a referral.' });
  assert.equal(matchesOpportunityApplication(manual, opportunity()), false);
});

test('finds only the matching application among multiple same-employer roles', () => {
  const first = application({ id: 'app_1', notes: writeApplicationIntelligence({ opportunity_id: 'opp_jobicy:99' }) });
  const second = application({ id: 'app_2' });
  assert.equal(findExistingOpportunityApplication([first, second], opportunity()).id, 'app_2');
  assert.equal(findExistingOpportunityApplication([first], opportunity()), null);
});
