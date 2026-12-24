# KaziKit

KaziKit is a Kenya-focused job-application toolkit built with React and PocketBase. It brings CV creation, job-application tracking, interview practice and AI-assisted cover-letter drafting into one web application.

> **Project status:** Active portfolio project. The repository contains the application UI and client-side workflows. Payment verification, AI API security and PocketBase access rules still require a server-side security review before the app should be treated as production-ready.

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

Vite prints the local development URL in the terminal.

### Environment configuration

The Paystack public key is read from:

```text
VITE_PAYSTACK_PUBLIC_KEY
```

Create a local `.env.local` file and set that variable if you need to exercise the payment UI. Vite exposes `VITE_*` variables to browser code, so **never put secret keys or private credentials in them**.

The PocketBase endpoint is currently configured in `src/api/pocketbase.js`. Review that configuration before using a different environment.

## Available scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Build the production assets |
| `npm run preview` | Preview a production build locally |
| `npm run lint` | Run ESLint |

There is currently no dedicated automated test script defined in `package.json`.

## Architecture at a glance

- `src/api/pocketbase.js` — PocketBase client and product/pricing definitions.
- `src/context/AuthContext.jsx` — authentication state and account actions.
- `src/pages/` — landing, account, dashboard and product workflows.
- `src/` — React application entry points and shared UI.

## Security and production-readiness notes

The current client code contains integration patterns that must be hardened before production use:

1. **AI requests:** the cover-letter page currently calls the Anthropic API directly from the browser. Move this request behind a trusted server endpoint, keep provider credentials server-side, and enforce authentication, input limits and usage controls.
2. **Payment confirmation:** the browser callback currently creates a purchase record in PocketBase. A trusted server must verify each Paystack transaction with Paystack before granting entitlements. Do not rely on a browser callback as proof of payment.
3. **Database permissions:** review PocketBase collection API rules for every user-owned collection. Confirm that users can only read and modify their own records and cannot grant themselves paid entitlements.
4. **Environment separation:** use separate development and production credentials and endpoints. Keep private credentials out of the frontend bundle.
5. **Marketing evidence:** remove or substantiate simulated activity, statistics and competitor comparisons before presenting them as factual claims.

These are known review items, not claims that the backend has already been secured or that an exploit has been demonstrated.

## Quality checks

Run the available checks locally:

```bash
npm run lint
npm run build
```

The repository does not currently define a test suite. Add focused tests for authentication, CV persistence, application tracking, payment entitlement handling and AI-request failure cases as the corresponding trusted backend flows are implemented.

## Portfolio context

KaziKit demonstrates a React application with multiple user workflows, client-side routing, authentication integration, data persistence through PocketBase and a product/pricing experience. It should be evaluated as an in-progress application rather than described as a fully production-hardened service.
