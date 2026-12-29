import { readApplicationIntelligence } from './application-intelligence.js';
import { canonicalizeOpportunityUrl } from './opportunity-identity.js';

/**
 * Matches an application to a provider opportunity using stable identity or
 * canonical URL. Role + employer alone are intentionally insufficient:
 * employers can advertise multiple openings with identical titles.
 */
export function matchesOpportunityApplication(application, opportunity) {
  if (!application || !opportunity) return false;
  const metadata = readApplicationIntelligence(application.notes);
  if (opportunity.opportunityId && metadata.opportunity_id) {
    return opportunity.opportunityId === metadata.opportunity_id;
  }
  const existingUrl = canonicalizeOpportunityUrl(metadata.canonical_job_url || metadata.job_url);
  const targetUrl = opportunity.canonicalUrl || canonicalizeOpportunityUrl(opportunity.url);
  return Boolean(existingUrl && targetUrl && existingUrl === targetUrl);
}

export function findExistingOpportunityApplication(applications = [], opportunity) {
  return applications.find(application => matchesOpportunityApplication(application, opportunity)) || null;
}
