# KaziKit

KaziKit is a Kenya-focused job-application toolkit built with React and PocketBase. It brings CV creation, job-application tracking, interview practice and AI-assisted cover-letter drafting into one web application.

> **Project status:** Active full-stack portfolio project. This branch adds authenticated server-side AI and payment endpoints alongside the React/PocketBase application. Live service configuration, PocketBase access rules and end-to-end verification are still required before production use.

## Product capabilities

The current application includes:

- **CV builder:** editable profile, work experience, education, skills, certifications, languages, achievements and referees.
- **CV presentation:** live preview with multiple visual templates, configurable section order and visibility, and accent colours.
- **Application tracking:** a dashboard and job-application workflow for recording and monitoring applications.
- **Interview preparation:** interview-practice content and paid access options.
- **Cover-letter drafting:** a form that combines a saved CV with a job description and selected writing tone.
- **Account and purchase UI:** registration, login, a pricing page and purchase-history display.

Feature availability and access can depend on the connected PocketBase data and payment configuration.

## Technology

- React 19
- Vite 8
- React Router 7
- PocketBase JavaScript SDK
- date-fns
- react-hot-toast
- ESLint 9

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
| `ANTHROPIC_API_KEY` | Authenticates AI cover-letter requests | Server only |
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

There is currently no dedicated automated test script defined in `package.json`.

## Architecture at a glance

- `src/api/pocketbase.js` — browser PocketBase client and product/pricing definitions.
- `src/api/server.js` — authenticated browser calls to the server API.
- `api/_lib/auth.js` — verifies PocketBase user sessions for server endpoints.
- `api/cover-letter.js` — server-side Anthropic integration with request validation.
- `api/payments/verify.js` — verifies Paystack transactions before writing entitlements to PocketBase.
- `src/context/AuthContext.jsx` — authentication state and account actions.
- `src/pages/` — landing, account, dashboard and product workflows.
- `src/` — React application entry points and shared UI.

## Security and production-readiness notes

The current client code contains integration patterns that must be hardened before production use:

1. **AI requests:** cover-letter generation now goes through an authenticated Vercel API endpoint. The Anthropic key remains server-side, input lengths and tone are validated, and the prompt treats CV/job-ad text as untrusted content. Add durable rate limiting, usage quotas and monitoring before public launch.
2. **Payment confirmation:** browser callbacks now send the reference to a server endpoint. The server checks the authenticated user, verifies the transaction with Paystack, validates currency and amount against a server-side product catalogue, and creates the entitlement through PocketBase server credentials. The endpoint checks for an existing Paystack reference before creating an entitlement and safely handles retries. Add this unique index in PocketBase to enforce one entitlement per payment under concurrent requests:

```sql
CREATE UNIQUE INDEX IF NOT EXISTS idx_kk_subscriptions_paystack_reference
ON kk_subscriptions (paystack_reference);
```
3. **PocketBase access rules:** inspect the live collection API rules for kk_users, kk_cvs, kk_subscriptions and application data. Client users must not be able to create or modify paid entitlements. This repository does not contain the live PocketBase schema/rules, so this review remains outstanding.
4. **Server credentials:** configure all server-only variables in Vercel. Keep AI, Paystack and PocketBase superuser credentials out of frontend variables and source control. Use production keys only after successful test-mode verification.
5. **Marketing integrity:** the landing page no longer presents fabricated activity, invented testimonials or unsupported competitor statistics as evidence.

The API code is implemented in this branch, but it has not yet been exercised against the live PocketBase and Paystack accounts. Do not enable paid production traffic until environment variables, collection rules and end-to-end payment tests have been verified.

## Quality checks

Run the available checks locally:

```bash
npm run lint
npm run build
```

A GitHub Actions workflow runs dependency auditing, `npm ci`, `npm run lint` and `npm run build` for pull requests and the portfolio branch. Dependabot is configured to propose weekly npm and GitHub Actions updates. There is not yet a dedicated automated test suite; add integration tests for authentication, CV persistence, payment verification/idempotency and AI-request failure cases.

## Portfolio context

KaziKit demonstrates a React application with multiple user workflows, client-side routing, authentication integration, data persistence through PocketBase and a product/pricing experience. It should be evaluated as an in-progress application rather than described as a fully production-hardened service.
