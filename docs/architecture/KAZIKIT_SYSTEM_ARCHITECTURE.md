# KaziKit System Architecture & Integration Blueprint

**Status:** Architecture baseline — proposed target model, grounded in the current `portfolio-readiness` branch.  
**Branch:** `portfolio-readiness`  
**Reviewed application-code head:** `0987e95d717589a7cd6b58697f00fb510f65464d`  
**Architecture document introduced at:** `5062da28370d84d013e9b7bd3f73b41f7831b293`  
**Rule:** This document is the source of truth for dependency order and module acceptance. A module is not complete because its page exists or its unit tests pass.

## 1. Product architecture

KaziKit is one candidate career operating system, not twelve independent tools.

The core flow is:

1. Candidate identity and career evidence are established once.
2. Evidence is securely stored and referenced, not repeatedly copied.
3. Career goals and eligibility preferences shape role-fit analysis.
4. Job discovery produces normalized, deduplicated opportunities.
5. Each opportunity can become a saved target and then an application.
6. Application preparation creates immutable, job-specific CV and letter versions.
7. Applications link to contacts, communications, follow-ups, documents and interviews.
8. Interview and application outcomes feed career development and future opportunity ranking.
9. The weekly plan schedules the work; the Dashboard reads the entire system.
10. Entitlements govern paid capabilities consistently across every entry point.

### System layers

- **Identity and tenant boundary:** authenticated user, account status, ownership and authorization.
- **Candidate profile:** one canonical, versioned professional profile and career preferences.
- **Evidence and documents:** source files, parsed/entered evidence, provenance, consent, retention and secure references.
- **Opportunity intelligence:** provider records, normalized opportunities, eligibility, salary normalization, freshness and duplicate groups.
- **Application lifecycle:** one application per candidate/opportunity, stage transitions, activity timeline, follow-ups and immutable submission snapshots.
- **Relationships:** people and organizations linked to opportunities and applications.
- **Career intelligence:** fit explanations, skill gaps, development goals, evidence-backed CV tailoring and interview feedback.
- **Orchestration:** domain events, notifications, reminders, task plans and audit history.
- **Experience:** the twelve navigation pages as views over shared domain services, not separate stores of truth.
- **Commercial controls:** verified purchases, entitlement catalogue, expiry and feature gates.

## 2. Canonical domain model

The following is the target logical model. It is **not** a claim that these collections or database constraints already exist in PocketBase. Before any live schema migration, inspect the actual PocketBase collections, API rules, indexes and existing records, then write a reversible migration plan.

| Logical entity | Purpose | Important relationships |
|---|---|---|
| CandidateProfile | Candidate's current professional facts and preferences | one per user; versioned |
| CandidateEvidence | Atomic evidence such as skill, achievement, qualification or experience | belongs to profile; has source/provenance |
| Document | File metadata, encrypted content reference, classification and retention | belongs to user; may support evidence, CV or application |
| CareerGoal | Target role, location, work eligibility, salary and constraints | belongs to candidate |
| SkillAssessment | Skill requirement, evidence strength, confidence and gap | links profile, goal and opportunity |
| DevelopmentGoal | Learning/practice action and proof of demonstrated skill | links candidate and skill gap |
| JobSource | Provider identity, URL, fetched/published/expiry evidence | many source records can map to one opportunity |
| Opportunity | Canonical vacancy with normalized role, employer, location, salary and requirements | has source records; can have many candidate saves/applications |
| OpportunityEvaluation | Eligibility result, fit dimensions, explanations and model/rules version | links candidate and opportunity |
| SavedOpportunity | Candidate's saved state, notes and next action | unique candidate + opportunity |
| Application | Candidate's application lifecycle for one opportunity | links opportunity, snapshots, contacts and events |
| ApplicationArtifact | Immutable submitted CV, letter and supporting-document references | belongs to application |
| ApplicationEvent | Append-only timeline for status changes, messages, tasks and outcomes | belongs to application |
| Person | Recruiter, hiring manager, referral or professional contact | can link to organization, opportunity and application |
| Organization | Employer/recruiter organization | linked to people and opportunities |
| Interaction | Email, call, message, meeting or other contact history | links person and optionally application/opportunity |
| Interview | Scheduled/completed interview, format, participants and feedback | belongs to application |
| InterviewPractice | Practice session, questions, answers and coaching results | links candidate and optionally application |
| WeeklyPlan / PlanTask | Scheduled actions and measurable progress | tasks reference domain records |
| Notification | Due reminders, alerts and user preferences | links to source record and action URL |
| DomainEvent | Durable, versioned record of important state transitions | actor, aggregate, event type and payload |
| Entitlement / Purchase | Verified purchase and effective feature access | belongs to user; server-verified |

### Required integrity rules

- Every user-owned record is scoped to the authenticated user; client-supplied `user` fields are never trusted as authorization.
- A canonical opportunity can have multiple source observations; provider duplicates must not create duplicate applications.
- An application must reference a canonical opportunity or retain an explicitly marked manual opportunity snapshot.
- One candidate cannot accidentally create duplicate active applications for the same opportunity without an explicit override.
- Submitted CV, cover letter and supporting files are immutable application artifacts. Editing the master CV later must not rewrite what was submitted.
- Every status transition records previous state, new state, actor and timestamp.
- Events are append-only; corrections are compensating events, not silent history rewrites.
- Local-only data must be labelled local-only and must not be presented as synchronized or backed up.
- Missing, stale or unavailable source data must be represented as unknown, never silently converted into a positive eligibility or entitlement result.
- Entitlements are created only by verified server-side payment workflows; all feature gates use one shared entitlement service.

## 3. Current branch reality — verified from source inspection

### Persisted/shared today

- `kk_users`: PocketBase authentication collection used by AuthContext.
- `kk_cvs`: CVBuilder, CareerAnalysis, CareerDevelopment, JobBoard and server-side cover-letter flow read the candidate CV.
- `kk_applications`: Applications and Dashboard use this collection. Application intelligence currently stores extra metadata in the existing `notes` field, including follow-ups, activity, job context, CV snapshots and cover-letter/practice information.
- `kk_subscriptions`: purchase and entitlement checks use this collection.
- `src/lib/application-intelligence.js`: central helpers for application metadata, activity, follow-ups, CV snapshots and interview practice metadata.

### Browser-local or transient today

- Document Vault: encrypted files and metadata are stored in browser IndexedDB database `kazikit-private-document-vault`, object store `documents`, indexed by `ownerId`; application links are stored in the local record. It is device/browser-local, not cloud-backed or cross-device synchronized. The page currently loads at most 200 applications for its link selector.  
- Recruiter & Network CRM: user-scoped `localStorage` key `kazikit-professional-contacts:<userId>`.
- Career Development: user-scoped `localStorage` key `kazikit-career-development:<userId>`.
- Weekly Job Plan: user/week-scoped `localStorage` key `kazikit-job-plan:<userId>:<week>`.
- Saved jobs: user-scoped `localStorage` key `kazikit:saved-jobs:<userId>`.
- Job alert definitions and seen IDs: user-scoped localStorage keys from `job-alerts`.
- Job discovery cache: browser-local cache.
- Cross-page job handoffs: `sessionStorage` keys for CV targeting, cover letter and interview prefill.
- CV application working copy: transient sessionStorage.

**Consequences:** these modules are not yet one synchronized, durable system. Local storage can be lost with browser/device changes and is not shared across devices. Session handoffs are temporary. Application notes are a compatibility store, not a scalable relational event model. This must be addressed deliberately, preserving existing data and avoiding a risky big-bang rewrite.

### Source-level integration risks already identified

- CVBuilder currently loads only the first CV record and a bounded purchase page; uniqueness and pagination behavior must be verified against real collection rules.
- JobBoard's create-application duplicate check reads a bounded first page of applications; this can miss older records.
- JobBoard saves a job as an application using copied role/company and job context in notes rather than a canonical opportunity foreign key.
- Several important modules persist to localStorage while applications and CVs persist to PocketBase. Document Vault stores encrypted bytes in IndexedDB, not PocketBase; its content cannot currently be attached to an application submission packet or retrieved on another device.  
- Career Fit saved reports are device-local and capped at 20; they are not durable shared evaluations linked to canonical opportunities.  
- Document Vault loads a bounded application list, so older application records may be absent from its linking selector.
- SessionStorage handoffs can fail across tabs and do not provide durable relationships.
- Live PocketBase collection schema, API rules, indexes and file storage policies are not included in this repository; do not invent their current state.

## 4. Cross-module contract

| Producer/action | Canonical record or event | Consumers |
|---|---|---|
| CV saved/updated | CandidateProfileVersioned | Fit Analysis, CV tailoring, cover letters, interview evidence, job ranking |
| Document added/verified | DocumentAdded / EvidenceVerified | CV Builder, Fit Analysis, applications, Interview Prep |
| Career target changed | CareerGoalChanged | Fit Analysis, Find Jobs, Weekly Plan, Dashboard |
| Vacancy ingested/refreshed | OpportunityDiscovered / OpportunityRefreshed | deduplication, eligibility, ranking, alerts, saved opportunities |
| Opportunity saved | OpportunitySaved | Weekly Plan, Dashboard, Applications |
| Application created | ApplicationCreated | CRM, reminders, weekly plan, Dashboard |
| Application stage changed | ApplicationStageChanged | timeline, reminders, analytics, Dashboard |
| Recruiter interaction recorded | ContactInteractionRecorded | related application timeline, follow-up queue, Dashboard |
| Interview scheduled | InterviewScheduled | Interview Prep, reminders, Weekly Plan, Dashboard |
| Interview feedback saved | InterviewFeedbackRecorded | application timeline, competency gaps, Career Development |
| Offer/rejection recorded | ApplicationOutcomeRecorded | conversion analytics, Career Fit, career strategy |
| Plan task completed | PlanTaskCompleted | related module progress, Dashboard |
| Purchase verified/expired | EntitlementChanged | shared feature gates, Upgrade, Dashboard |

Every event contract must include: `eventId`, `eventType`, `schemaVersion`, `occurredAt`, `actorUserId`, `aggregateType`, `aggregateId`, `correlationId`, and a validated payload. Events must be idempotently consumed. Sensitive CV/document contents must never be copied into general event payloads; events carry IDs and minimal metadata only.

## 5. Foundation implementation started

The branch now contains `src/lib/domain-events.js` and `test/domain-events.test.js`.

Implemented in this first slice:
- A controlled vocabulary for profile, evidence, career goal, opportunity, application, contact, interview, development, plan and entitlement events.
- A versioned event envelope requiring event ID, actor, aggregate, correlation ID and valid timestamp.
- Payload validation for plain JSON values, bounded size and nesting.
- Rejection of credentials, encrypted file bytes and raw CV/document content in event payloads.
- Immutable event envelopes and nested payloads.

Not implemented yet:
- Durable PocketBase event storage, server-side authorization, unique event IDs, outbox/consumer processing, retries, dead-letter handling or replay.
- Live schema and access-rule inspection.
- Integration of existing module writes with these contracts.

The helper is a contract boundary only; it does not claim to publish, persist or synchronize events.

## 6. Dependency-first implementation sequence

The existing sidebar order is a presentation choice, not the engineering sequence.

| Build order | Navigation item | Dependencies that must exist first | Required exit result |
|---:|---|---|---|
| 0 | Shared platform foundation (not a nav item) | Existing authentication and PocketBase baseline | Ownership/security model, canonical entity map, event contracts, migration strategy, shared service boundaries and integration tests |
| 1 | CV Builder | Foundation | Canonical candidate profile, version history, evidence provenance, safe import/export and shared profile service |
| 2 | Document Vault | Profile and foundation | Durable document metadata, secure storage contract, file classification, links to evidence and applications, access/retention controls |
| 3 | Career Fit Analysis | Profile, evidence and goals | Explainable multi-dimension evaluation with confidence, eligibility separated from fit, reusable gap records |
| 4 | Career Development | Skill gaps and profile evidence | Development actions linked to gaps, milestones, proof and demonstrated-skill feedback |
| 5 | Find Jobs | Profile, goals, fit and opportunity model | Multi-source ingestion, normalization, deduplication, eligibility, salary normalization, freshness and saved-opportunity records |
| 6 | Recruiter & Network CRM | People/organizations and opportunity/application relationships | Durable contacts, interaction timeline, linked recruiters and follow-ups |
| 7 | Cover Letter AI | Profile, opportunity, evidence and document services | Job-specific, factual letter versions linked to opportunity and application; safe export |
| 8 | Applications | Opportunity, artifacts, CRM and event services | Complete lifecycle, immutable submission packet, activity history, reminders, import/export and outcome capture |
| 9 | Interview Prep | Application snapshot, opportunity requirements and evidence | Vacancy-specific prep, practice, feedback and linked competency gaps |
| 10 | Weekly Job Plan | All workflow modules and notifications | Plans generated from actual priorities and tasks linked to records; completion updates source records |
| 11 | Dashboard | All domain services and event summaries | Accurate whole-system cockpit, real actions, cross-module alerts and outcome intelligence |
| 12 | Buy / Upgrade | Shared entitlement service and audited feature gates | Transparent catalogue, verified payment, idempotency, entitlement lifecycle and consistent access checks |

## 7. How we migrate without breaking existing users

1. Inventory every current PocketBase collection, field, index, API rule and existing record before proposing schema changes.
2. Inventory browser storage keys and their actual payload shapes; add safe versioned readers and export/backup paths.
3. Introduce canonical service interfaces while retaining old readers.
4. Backfill existing application notes and local records into canonical records only after collision, ownership and data-loss tests.
5. Dual-read/dual-write only where necessary, with explicit reconciliation and telemetry; avoid indefinite dual-write.
6. Move each module to the shared service in dependency order.
7. Verify old records remain accessible and correctly linked; only then deprecate compatibility paths.
8. Do not delete local data or existing collections as part of an unverified migration.

## 8. Quality gates and evidence

A navigation item is complete only when all of these pass:

- Full screen/state inventory: loading, empty, populated, invalid, error, offline, permission-denied and mobile.
- Every button, link, keyboard action and destructive action tested.
- All reads/writes use shared domain services and correct user ownership.
- Producer-to-consumer flows verified in both directions where appropriate.
- No silent data loss, duplicated records, stale status or false positive entitlement.
- Unit tests for domain rules and malformed input.
- Integration tests for persistence, authorization, idempotency and migration compatibility.
- Browser E2E tests for the complete user journey, not just route existence.
- Accessibility and responsive checks.
- Security review of data exposure, file access, user isolation and payment/entitlement boundaries.
- Dependency audit reviewed; lint, unit/integration tests, E2E and production build pass on the exact latest commit.
- Evidence recorded in the module checklist with commit and CI run identifiers.

## 9. Competitor differentiation — measurable, not marketing claims

KaziKit should compete on workflow depth and trust, not inflated feature counts:

1. One candidate evidence graph reused across CVs, fit, letters, applications and interviews.
2. Explainable job ranking that separates legal/work eligibility from role fit and preference fit.
3. Opportunity provenance and freshness, including source observations and duplicate resolution.
4. Immutable, auditable application packets showing exactly what was submitted.
5. Recruiter relationship intelligence linked to actual opportunities and application stages.
6. Interview coaching grounded in submitted evidence, with feedback feeding development plans.
7. A closed-loop job search plan driven by real overdue tasks, opportunity changes and application outcomes.
8. Privacy-first controls, portable export and honest labels for local-only/offline data.
9. Accessible, low-bandwidth, mobile-friendly workflows that do not require paid AI to remain useful.
10. Transparent confidence, uncertainty and limitations; no fabricated job facts, candidate credentials or hiring predictions.

Do not claim KaziKit is "10x better" until comparative usability, accuracy, task-completion and reliability tests support that claim.

## 10. Module checklist

| Module | Status | Evidence required before checkmark |
|---|---|---|
| Shared platform foundation | In progress | Repository inventory, immutable event-envelope contract, candidate-profile adapter and focused tests added; still needs live schema/rules inventory, server-side unique ownership constraint, durable event persistence/outbox, authorization tests and integration proof |
| CV Builder | In progress | Canonical profile service, website/certification evidence fields, accessible editor, defensive restoration and authenticated browser journeys |
| Document Vault | Not started in new sequence | Secure storage, provenance, links, access tests and CI |
| Career Fit Analysis | Not started in new sequence | Explainable evaluations and reusable gap records |
| Career Development | Not started in new sequence | Linked skill gaps, milestones and evidence |
| Find Jobs | Not started in new sequence | Canonical opportunities, dedupe, eligibility, freshness and alerts |
| Recruiter & Network CRM | Not started in new sequence | Durable linked contacts and interaction events |
| Cover Letter AI | Not started in new sequence | Grounded versions linked to opportunities/applications |
| Applications | Not started in new sequence | Canonical lifecycle and immutable application packet |
| Interview Prep | Not started in new sequence | Application-grounded sessions and feedback loop |
| Weekly Job Plan | Not started in new sequence | Domain-linked task orchestration |
| Dashboard | Existing work; not signed off | Whole-system integration and all quality gates |
| Buy / Upgrade | Not started in new sequence | One entitlement service and end-to-end payment proof |

**No merge, production deployment, destructive migration or paid-service activation is authorized by this blueprint.**


### 10.1 Candidate profile service — first implementation slice

The repository confirms that `kk_cvs` is the current candidate profile collection and `user` is its owner relation. The initial implementation used independent first-record lookups across several pages; those consumers now route through the shared candidate-profile adapter, which fetches up to two owner-matched rows and fails closed on duplicates.

Added `src/lib/candidate-profile.js` as the shared adapter boundary:

- Reads at most two records for the authenticated owner so duplicate profiles are detected rather than silently hidden.
- Fails closed on duplicate records or an owner mismatch; duplicate-integrity errors carry HTTP 409 when surfaced through the server-side API.
- Creates or updates only after the canonical record check succeeds.
- Forces the owner field from the authenticated session and strips PocketBase system fields from writes.
- Requires a non-empty candidate name, matching the existing CV Builder's save requirement.

Added `test/candidate-profile.test.js` with nine test cases for the contract, owner-filtered reads, empty state, duplicates, owner mismatch, spoofed ownership, create/update behaviour and invalid input.

**Important remaining constraint:** the adapter is a client-side integrity boundary, not a server authorization mechanism. It cannot prevent concurrent first-save races. A server-side unique constraint on the owner relation and verified PocketBase collection API rules are still required. The live PocketBase schema and rules have not been inspected, so no migration or security claim is made. The sibling `kazi-connect` repository points at the same Fly.io PocketBase host, but its checked-in schema export describes only `kc_*` collections; it does not establish the structure or rules for KaziKit's `kk_*` collections. The adapter is now wired into CV Builder (load and save), Career Fit Analysis, Career Development, Find Jobs, Applications (snapshot save and comparison), the Cover Letter page and its server-side generation flow, and Interview Prep. These pages no longer use their previous first-record CV lookup paths. The application-specific CV snapshots remain separate immutable-in-practice copies in application metadata; they are not replaced by the live profile.

CI run 768 completed successfully after a React lint correction: unit tests, browser smoke tests, lint and production build all passed for the candidate-profile consumer integration and opportunity identity changes. CI run 776 also completed successfully with unit tests, browser tests, lint and production build for exact opportunity-to-application matching. CI run 780, including the server-side Cover Letter integration and all opportunity matching changes, completed successfully: 262 unit tests passed, all 7 browser smoke tests passed, lint passed and the production build passed. The dependency-audit step executed, but the workflow uses `|| true`, so its success is not a clean-vulnerability guarantee; advisories still require separate review.


### 10.2 Opportunity identity — provider-scoped first implementation

The existing job feed normalizes Jobicy, Remote OK and Himalayas listings into a shared display shape containing provider `id`, `sourceId`, `source`, `title`, `company` and `url`. Existing cross-source duplicate detection intentionally labels possible duplicates without merging listings, because two openings can share the same employer and role.

Added `src/lib/opportunity-identity.js`:

- Produces a stable provider-scoped `opportunityId` from provider + provider ID, with a canonical secure URL fallback when the provider ID is absent.
- Canonicalizes HTTPS URLs by lowercasing hostnames, removing fragments and common tracking parameters, sorting remaining query parameters and trimming trailing path slashes.
- Keeps provider listings separate across sources; it does not auto-merge possible cross-provider duplicates.
- Rejects incomplete listings and non-HTTPS application URLs.

Integrated identity metadata into the normalized JobBoard feed before caching and into new application metadata. `application-intelligence.js` now round-trips `opportunity_id` and `canonical_job_url`, preserving the source listing reference with the application. This is a stable identity contract, not yet a durable PocketBase opportunity table or a server-enforced one-application-per-opportunity constraint.

Added ten opportunity identity tests covering URL canonicalization, tracking parameters, HTTPS validation, provider scoping, source ID fallback and source-field preservation.


### 10.3 Opportunity-to-application matching

Added `src/lib/opportunity-application-match.js` to match a new listing against the candidate's application history by exact provider-scoped opportunity ID, falling back to canonical URL for older application metadata. Matching by title + employer alone is deliberately rejected because one employer can advertise multiple distinct openings with the same title.

JobBoard now retrieves the user's complete paginated application history for this check rather than inspecting only the first 200 rows. New tracked applications retain the opportunity ID and canonical URL in their existing application-intelligence metadata. Added five unit tests for exact identity, legacy URL fallback, same-role/different-opening separation and manual application behaviour.

This improves client-side duplicate detection but does not provide a database uniqueness constraint or eliminate simultaneous concurrent create races. A durable canonical `kk_opportunities` collection and server-side transaction/idempotency boundary remain part of the foundation backlog and require verified PocketBase schema/API access.


### 10.4 CV Builder audit — first hardening slice

The first CV Builder review found that the stored profile included a `website` field but the editor and preview did not expose it. Added a Portfolio / Website field and included it in both CV header variants. Exposed certification credential-verification URLs in the editor and preview; the URLs are retained in job-specific CV snapshots and working copies. Also improved keyboard access for accent-colour choices, photo upload and section selection/reordering controls, and made the two-column editor collapse to one column on narrower screens.

Hardened CV restoration in `src/lib/cv-profile-state.js` so malformed nested arrays, duplicate/non-string skills, invalid template names, accent values, hidden section IDs and unsafe photo payloads are repaired rather than passed directly into the editor. CV photo uploads now accept JPG, PNG and WebP only; restored photo data must be a bounded raster data URL. Added defensive restoration tests. CI run 852 verified this hardening slice with 267 unit tests, all 9 browser tests, lint and production build passing. The two new authenticated CV Builder journeys verify canonical profile creation/save/website preview and fail-closed behaviour when duplicate profiles are returned. This is not a CV Builder completion sign-off: the full module still requires end-to-end editing/export/ATS/working-copy flows, accessibility, responsive behaviour, persistence and real-user journey tests.
