# KaziKit

KaziKit is a Kenya-focused job-application toolkit built with React and PocketBase. It brings CV creation, job-application tracking, interview practice and AI-assisted cover-letter drafting into one web application.

> **Project status:** Active full-stack portfolio project. The application includes authenticated server-side AI and payment endpoints, automated unit tests, and a React/PocketBase frontend. Live service configuration, PocketBase access rules and end-to-end verification remain required before production use.

## Product capabilities

- **CV builder:** editable profile, work experience, education, skills, certifications, languages, achievements and referees.
- **CV presentation:** live preview with multiple visual templates, configurable section order and visibility, and accent colours.
- **Application tracking:** dashboard and workflow for recording, searching, filtering and updating job applications.
- **Interview preparation:** interview-practice content and paid access options.
- **AI cover-letter drafting:** combines a saved CV with a job description and selected writing tone through an authenticated server-side Career Intelligence engine. The engine analyses job requirements against saved CV evidence and generates a factual fallback letter without requiring an external AI API.
- **Account and purchase UI:** registration, login, restored-session checks, password-reset requests, pricing and purchase-history display.

Feature availability and access can depend on the connected PocketBase data and payment configuration.

## Technology

- React 19, Vite 8 and React Router 7
- Node.js serverless API routes on Vercel
- PocketBase JavaScript SDK for authentication and persistence
- Deterministic KaziKit Career Intelligence engine for CV-to-job analysis and cover-letter generation
- Optional external AI providers are a future enhancement; no AI provider key is required for the current cover-letter engine
- Paystack transaction verification
- Node.js built-in test runner and ESLint 9

## Run locally

### Requirements

- Node.js compatible with the Vite version in `package.json`
- npm
- Access to a configured PocketBase instance for authenticated and data-backed flows

### Install and start

```bash
npm install
npm run dev
```

Vite prints the local development URL in the terminal. This starts the browser app only; it does not run the serverless API routes. To test the complete app locally, install/use the Vercel CLI and run `npx vercel dev` from the repository root after configuring the environment variables.

### Environment configuration

Copy `.env.example` to `.env.local` for local development. The browser reads only `VITE_PAYSTACK_PUBLIC_KEY`; Vite exposes every `VITE_*` variable to the browser bundle, so **never put a secret in a `VITE_*` variable**.

The server-side API functions also require these environment variables in Vercel (and in the local serverless development environment):

| Variable | Purpose | Exposure |
| --- | --- | --- |
| `POCKETBASE_URL` | PocketBase server URL | Server only |
| `KAZIKIT_COVER_LETTER_SECRET` | Encrypts short-lived cover-letter unlock tokens; use a random secret of at least 32 characters | Server only |
| `PAYSTACK_SECRET_KEY` | Verifies Paystack transactions | Server only |
| `POCKETBASE_SUPERUSER_EMAIL` | Server-side PocketBase entitlement writer | Server only |
| `POCKETBASE_SUPERUSER_PASSWORD` | Server-side PocketBase entitlement writer | Server only |

Never commit real values. The PocketBase superuser is highly privileged: use a dedicated account for this integration, keep it server-only, restrict who can change its Vercel variables, and rotate its password. The existing browser PocketBase URL is configured in `src/api/pocketbase.js` and should be aligned with `POCKETBASE_URL` when deploying to another environment.

## Available scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Build the production assets |
| `npm run preview` | Preview a production build locally |
| `npm run lint` | Run ESLint |
| `npm test` | Run Node.js unit tests |

## Architecture at a glance

- `src/api/pocketbase.js` — browser PocketBase client and product/pricing definitions.
- `src/api/server.js` — authenticated browser calls to server API routes.
- `lib/server-auth.js` — validates PocketBase user sessions for server endpoints.
- `lib/payment-validation.js` — pure payment request and Paystack transaction validation rules.
- `lib/cover-letter-validation.js` — pure AI request validation and supported writing tones.
- `lib/career-intelligence/cover-letter.js` — CV-to-job requirement matching, evidence selection and rule-based cover-letter generation.
- `lib/career-intelligence/interview.js` — job-focused interview question generation, CV evidence mapping, STAR-L answer frameworks and answer-structure checks.
- `src/pages/CareerAnalysis.jsx` — interactive CV-to-vacancy fit and gap analysis with locally saved, downloadable reports.
- `src/pages/InterviewPrep.jsx` — personalised interview practice using the candidate's saved CV and target job description.
- `api/cover-letter.js` — authenticated Career Intelligence endpoint using the user's saved CV.
- `api/payments/verify.js` — verifies Paystack transactions before writing entitlements to PocketBase.
- `src/context/AuthContext.jsx` — authentication state and account actions.
- `src/pages/` — landing, account, dashboard and product workflows.
- `test/` — automated unit tests for payment and cover-letter validation.

## Security and production-readiness notes

1. **Career Intelligence:** cover-letter generation goes through an authenticated Vercel API endpoint. The current engine runs without a paid AI API key, matches a controlled set of job requirements against CV evidence, labels missing requirements and avoids inventing candidate facts. Its fit indicator is keyword-based, not a hiring prediction. Durable rate limiting and monitoring are still needed before public launch.
2. **Payment confirmation:** the server checks the authenticated user, verifies the transaction with Paystack, validates currency and amount against a server-side product catalogue, and creates the entitlement through PocketBase server credentials. The endpoint checks for an existing Paystack reference and handles retries. Add this unique index in PocketBase to enforce one entitlement per payment under concurrent requests:

```sql
CREATE UNIQUE INDEX IF NOT EXISTS idx_kk_subscriptions_paystack_reference
ON kk_subscriptions (paystack_reference);
```

3. **Account sessions and recovery:** the client refreshes a stored PocketBase session before rendering protected routes, clears an expired session, normalises account email addresses and sends password-reset requests through PocketBase. New registrations set email visibility to false. Password-reset delivery still depends on the live PocketBase SMTP/mail configuration. These client checks do not replace server-side collection rules.

3. **PocketBase access rules:** inspect the live collection API rules for kk_users, kk_cvs, kk_subscriptions and application data. Client users must not be able to create or modify paid entitlements. This repository does not contain the live PocketBase schema/rules, so this review remains outstanding.
4. **Server credentials:** configure all server-only variables in Vercel. Keep AI, Paystack and PocketBase superuser credentials out of frontend variables and source control. Use production keys only after successful test-mode verification.
5. **Dependency risk:** CI reports npm audit advisories; these must be reviewed and resolved or explicitly risk-assessed before a production launch.

The API code has not yet been exercised against the live PocketBase and Paystack accounts. Do not enable paid production traffic until environment variables, collection rules and end-to-end payment tests have been verified.

## Quality checks

Run:

```bash
npm test
npm run lint
npm run build
```

GitHub Actions runs dependency auditing, automated tests, ESLint and a production build for pull requests and the portfolio branch. Dependabot proposes weekly npm and GitHub Actions updates. Current unit tests cover payment reference ownership, transaction status/currency/amount validation, cover-letter input constraints, CV-to-job evidence matching, interview question generation and STAR-L answer structure. Integration tests for authentication, CV persistence, payment idempotency and AI failure cases remain future work.

## Portfolio context

KaziKit demonstrates a React application with multiple user workflows, client-side routing, authentication integration, data persistence through PocketBase, server-side AI integration, payment verification, automated tests and CI. It should be evaluated as an in-progress application rather than described as a fully production-hardened service.
