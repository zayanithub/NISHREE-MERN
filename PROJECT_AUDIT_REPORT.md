# Project Audit Report

**Status:** Source-level production-readiness audit completed; production readiness is **not established**.
**Scope:** Existing React/Vite storefront, Express/Mongoose API, authentication, payment/inventory, billing, tests and deployment configuration. Production accounts, data, credentials and services were not accessed.

## Executive summary

The application has established customer/admin authentication, OTP/password-reset flows, order and inventory controls, PhonePe checkout/webhook/reconciliation, and server-generated private draft invoice PDFs. The reviewed source did not reveal an obvious exploitable defect in authentication/authorization, customer ownership checks, uploads, webhooks or validated query paths. This was not a penetration test.

The high-severity dependency advisories found in the initial npm audits were fixed by lockfile updates. The current backend and frontend audits report zero vulnerabilities. Production source maps are disabled. The backend test suite passes 217/217, including the three local HTTP tests previously blocked by loopback restrictions.

Important release risks remain: API rate limits use an in-memory per-process store; production MongoDB connection budgeting and backup/restore have not been tested; no production-like load/accessibility/performance or external security testing was run; and no PhonePe Sandbox webhook was received. GST configuration and statutory invoice issuance remain blocked pending seller/accountant approval.

## Severity summary

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | 🔴 CRITICAL | — | — | No confirmed critical vulnerability in the reviewed application paths. | 9/10 |
| 2 | 🟠 HIGH | [Backend/package-lock.json](Backend/package-lock.json) | 493-2084 | **Resolved:** initial npm audit found high advisories affecting body-parser, follow-redirects, Mongoose and Multer; updated lockfiles now audit clean. | 10/10 |
| 3 | 🟡 MEDIUM | [Frontend/vite.config.js](Frontend/vite.config.js) | 62-64 | **Resolved:** production source-map generation is disabled. See `TESTING_REPORT.md` for build artifact verification. | 10/10 |
| 4 | 🟡 MEDIUM | [Backend/app.js](Backend/app.js) | 95-113 | In-memory rate-limit state is not shared across multiple API instances; deploy a shared store and validate proxy/IP behavior before scaling. | 9/10 |
| 5 | 🟡 MEDIUM | [Backend/config/DBconfig.js](Backend/config/DBconfig.js) | 17-24 | MongoDB pool sizing/timeouts are not explicit; validate total connection budget and resilience against the production topology. | 8/10 |
| 6 | ⚪ LOW | [Frontend/package.json](Frontend/package.json) | 5-15 | No dedicated frontend unit/E2E test command is configured. | 10/10 |

## Review areas

- **Authentication and authorization:** password hashing, access/refresh flow, email OTP verification/resend and password-reset challenges are present. Admin RBAC is used; customer order/payment/invoice lookups are owner-scoped. Local authorization tests pass.
- **Cybersecurity:** Helmet, CORS allow-listing, request/schema validation, rate limits, upload validation, OTP attempt/expiry controls and private invoice downloads are implemented. The source review is not an exhaustive CSRF/XSS/penetration test.
- **Payments and inventory:** server-derived order amounts, provider status verification, webhook authentication/deduplication, delayed payment reconciliation, idempotent processing and guarded inventory transitions are present and tested with mocks. Real PhonePe integration remains unverified.
- **Network reliability:** Axios uses a 20-second timeout and auth-refresh flow. A timeout is not treated as proof a state-changing request failed; signup recovery and critical operation idempotency are handled at service level. No blanket retries are applied to non-idempotent operations.
- **Database:** Mongoose models include indexes and selected list APIs paginate. Production index application, query plans, pool sizing, backup/restore and multi-instance connection budget were not validated.
- **Files and performance:** private server-side draft PDF generation and responsive AVIF/WebP assets exist; Vite production source maps are disabled. The completed build's entry JS is 437.30 kB (134.57 kB gzip), CSS 290.14 kB (52.38 kB gzip), and zero `.map` files were emitted. Several multi-megabyte original PNG fallbacks remain in `dist`. No Lighthouse, Web Vitals, load, stress or soak test was performed.
- **Email:** OTP and transactional notification/outbox mechanisms exist. Provider credentials, sender verification and delivery reliability require staging validation.
- **Tax/invoices:** unverified generic tax defaults and inferred HSN data are not legal facts. Confirmation flags default false, customer production order creation is gated, and PDFs are draft billing copies only.
- **Deployment:** Vercel/Render-oriented configuration exists. Actual TLS, secrets, database restrictions, persistent PDF storage, monitoring, rollback and backup setup were not accessed.

## Verification snapshot

- Backend full suite: **217/217 passed**.
- Focused payment, webhook/refund, invoice/authorization, tax and inventory regressions: **59/59 passed**.
- Backend syntax: **277 JavaScript files passed**.
- Frontend lint: passed.
- Backend and frontend `npm audit --audit-level=low`: **0 vulnerabilities**.
- Frontend production build: passed with Vite 8.3.4, 2,661 modules transformed; `.map` artifact count is 0.
- No live PhonePe Sandbox delivery, production database/deployment, real payment/refund, backup restore, load test, or formal penetration test was performed.

## Required before launch

1. Complete PhonePe Sandbox dashboard setup and receive/verify real Sandbox events; do not claim UAT before evidence is recorded.
2. Obtain written business/accountant confirmation for seller identity/GSTIN, product-wise HSN/rates, price basis, place of supply, charge treatment and invoice timing.
3. Keep production tax/invoice confirmation disabled until legal data and the statutory invoice lifecycle are reviewed and implemented.
4. Configure private persistent shared invoice storage; test access, backups and restore.
5. Validate deployed proxy/CORS/cookies/secrets, shared rate limiting, MongoDB capacity/indexes/backups, monitoring, alerts and rollback.
6. Run staging load/concurrency, responsive/accessibility, frontend E2E and security testing.

See [PRODUCTION_READINESS_AUDIT.md](PRODUCTION_READINESS_AUDIT.md) for detailed evidence and classifications, [TESTING_REPORT.md](TESTING_REPORT.md) for commands, and [PRODUCTION_LAUNCH_CHECKLIST.md](PRODUCTION_LAUNCH_CHECKLIST.md) for release gates.
