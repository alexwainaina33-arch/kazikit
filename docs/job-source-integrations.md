# KaziKit job-source integrations

## Current live sources

KaziKit's Find Jobs page currently combines three independent feeds:

- **Jobicy** — public remote-job feed. KaziKit requests APAC, EMEA and anywhere listings.
- **Remote OK** — public remote-job feed. KaziKit keeps the provider's original listing URL and verification signal.
- **Himalayas** — public JSON API, queried server-side for Kenya-eligible and worldwide remote roles. The browser never receives the provider API key.

Each normalized record retains its source name and provider URL. KaziKit deduplicates provider IDs, removes expired Himalayas listings, labels empty location restrictions as Worldwide, and warns applicants to confirm eligibility before applying. Himalayas Apply links must remain the provider's `applicationLink`; visible source credit is required.

## Himalayas API key (optional)

The public API works without a key. A free developer key raises the account allowance to 60 requests/minute and 10,000 requests/day. The allowance is not unlimited and is shared by keys on the account. The API is cached for up to an hour for search responses.

If traffic warrants a key:

1. Create a developer key at https://himalayas.app/signup/developer.
2. Add it to the Vercel project's Preview and Production environments as `HIMALAYAS_API_KEY`.
3. Redeploy both environments.
4. Never put the key in Vite variables, browser code, URLs, Git, or logs.

The KaziKit endpoint works without the key, so the integration does not block local builds or deployments if it is absent.

## Other candidate providers (not enabled yet)

- **Jooble** — country-specific API keys; its published free plan currently allows 100 requests/day per key per country. Useful to investigate for Kenya and East Africa, but requires approval and source-specific display terms.
- **Adzuna** — free evaluation key, but usage terms distinguish public job listings from login-only or commercial use. KaziKit's logged-in job board needs written confirmation or the correct commercial licence before enabling it.
- **Greenhouse, Lever and Ashby public job-board endpoints** — no key for public reads, but each request needs a known employer board identifier. These are best used for a curated employer directory with links to the employer's own career page, not as a broad job search API.
- **Arbeitnow / Remotive** — useful international feeds, but geographic coverage and attribution / refresh restrictions need to be respected. They are not a substitute for verified Kenya-specific vacancies.

## Provider integration checklist

Before enabling a new source:

- Confirm API access and commercial display rights from the provider's own documentation.
- Preserve the original apply URL and visible attribution.
- Validate URLs and required fields; never invent employers, salaries, locations, or verification.
- Handle rate limits, provider outages, caching, pagination and expiry.
- Keep API keys server-side.
- Add deterministic normalization tests and source-failure tests.
- Do not auto-submit applications to third-party platforms without explicit user action and platform permission.
