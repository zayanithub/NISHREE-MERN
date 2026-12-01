# Production Readiness Audit

**Status:** Local source review and automated checks; production readiness is **not established**.
**Scope:** Existing React/Vite storefront and Express/Mongoose API, their tests and deployment configuration. No production database, PhonePe dashboard, deployment account, or live credentials were accessed.

## Executive summary

The project is an established ecommerce system with customer/admin authentication, catalogue, cart, orders, stock reservations, PhonePe checkout/webhooks/reconciliation, refunds, notifications, and draft invoice PDFs. The previous source-level security review found no obvious exploitable application-code defect in the reviewed authentication, role checks, owner-scoped order/payment access, upload validation, webhook verification, or query paths. This was not a penetration test.

The concrete high-severity dependency advisories found in the initial npm audit have been addressed. Current backend and frontend `npm audit --audit-level=low` results are clean. Frontend production source maps are disabled. The main remaining risks are operational: the default in-memory rate-limit store is not shared across instances, production MongoDB connection capacity and backups need operator validation, and no production-like load/accessibility/performance or external provider test has been performed.

GST settings and statutory invoice issuance remain explicitly blocked pending seller/accountant confirmation. PhonePe Sandbox interoperability remains unverified. **Do not describe or deploy this project as production-ready on the basis of this local audit.**

## Architecture reviewed

| Area | Evidence reviewed |
|---|---|
| Frontend | React 19, React Router 7, Vite 8, Axios; `Frontend/src` |
| Backend | Node.js >=20, Express 5, Mongoose 9, MongoDB; `Backend` |
| Key backend areas | 46 model files, 43 route files, 41 controllers, 43 service files, 12 middleware files; 282 project JavaScript/MJS files excluding dependencies |
| Authentication | `Backend/service/authService.js`, `Backend/models/User.js`, `Backend/models/OTPVerification.js`, auth routes/middleware |
| Payments | `Backend/service/phonepePaymentService.js`, `phonepeWebhookService.js`, `phonepeReconciliationService.js`, payment/order/inventory services |
| Billing | Invoice/tax models, PDF service/controller, private storage and authorization tests |
| Deployment | Vercel frontend configuration and Render-oriented API configuration/docs; actual deployments were not accessed |

## Findings and severity

Severity reflects current state after the changes below. Resolved findings are recorded for traceability; remaining operational items are not assertions of an exploitable application vulnerability.

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | 🔴 CRITICAL | — | — | No confirmed critical vulnerability in the reviewed application paths. | 9/10 |
| 2 | 🟠 HIGH | [Backend/package-lock.json](Backend/package-lock.json) | 493-2084 | **Resolved:** the initial audit reported high advisories in body-parser, follow-redirects, Mongoose and Multer. Lockfile dependencies were updated; current audit reports zero advisories. | 10/10 |
| 3 | 🟡 MEDIUM | [Frontend/vite.config.js](Frontend/vite.config.js) | 62-64 | **Resolved:** production source-map generation is disabled; the completed Vite build produced zero `.map` files. | 10/10 |
| 4 | 🟡 MEDIUM | [Backend/app.js](Backend/app.js) | 95-113 | Rate limits use the package's default in-process store. Counters are not shared across multiple API instances, weakening aggregate limits under horizontal scaling. Configure a shared store and proxy/IP behavior before scaling. | 9/10 |
| 5 | 🟡 MEDIUM | [Backend/config/DBconfig.js](Backend/config/DBconfig.js) | 17-24 | MongoDB connects without explicit pool sizing/timeouts. Defaults may be appropriate for a single instance, but total connection budget and resilience need production-topology validation. | 8/10 |
| 6 | ⚪ LOW | [Frontend/package.json](Frontend/package.json) | 5-15 | No dedicated frontend unit/E2E test command is configured; UI regression coverage is consequently limited. | 10/10 |

The exact package versions after remediation include backend body-parser 2.4.0, follow-redirects 1.16.3, Mongoose 9.13.1 and Multer 2.5.0; frontend follow-redirects 1.16.3 and React Router 7.18.7. Backend `minimatch` is pinned by an npm override to the compatible 11.x line. No direct runtime dependency was added.

## Security and application review

- **Authentication:** Existing password hashing, access/refresh token flow, email OTP verification/resend, password-reset challenge, and verified-customer login checks are present. OTPs are hashed, expire, and have attempt limits. Refresh/session cookie deployment settings and secret rotation still require host-level verification.
- **Authorization/IDOR:** Customer order/payment access is scoped to the authenticated user; admin routes use admin auth/permissions. Invoice PDF routes verify customer ownership and invoice/order linkage. Local authorization tests pass; no live identity provider or production role configuration was tested.
- **Input and API security:** Zod validation, Mongoose schema constraints, Helmet, exact-origin CORS configuration, authentication challenge limits, global API limits, and upload type/size checks are present. Review configured origins, proxy trust, and limit behavior against the actual ingress before launch.
- **CSRF/XSS/NoSQL:** No obvious exploitable issue was found in the reviewed paths. This source review is not a formal CSRF/XSS penetration test; retain server-side validation, context-safe rendering, cookie controls, and an external test before production.
- **Uploads and private documents:** Image upload validation is implemented. Invoice PDFs are generated server-side and stored outside public frontend assets; download routes enforce ownership/admin authorization and private/no-store response headers. A durable, private, shared production storage mount and its backup/restore remain unverified.
- **Payments/webhooks:** Amounts are derived from saved orders; the browser redirect is not accepted as proof of payment. Webhooks authenticate the raw request, deduplicate events, and re-check provider state. PhonePe Order Status reconciliation handles delayed success and leaves pending/unknown states unresolved. Duplicate processing and stock transitions have automated tests. Real PhonePe headers, signatures, events and timing still need Sandbox UAT.
- **Inventory/orders:** Reservation and stock transitions use guarded/atomic updates and idempotent release paths. Automated tests cover concurrency and duplicate release; production MongoDB topology and real concurrent load have not been tested.
- **GST/invoices:** Generic legacy tax values and inferred HSN data are not approved tax facts. Default-false confirmation gates prevent production checkout/issuance until approval. PDFs are draft billing copies only; do not treat them as statutory invoices.

## Performance, network and database assessment

- Route-level lazy loading and responsive AVIF/WebP image variants are present. Vercel asset caching is configured. The completed build transformed 2,661 modules; the entry JavaScript bundle is 437.30 kB (134.57 kB gzip) and global CSS is 290.14 kB (52.38 kB gzip). Several original PNG fallback assets of 2.1-2.9 MB are also emitted; responsive variants exist, but actual page waterfall/lazy-load behavior should be checked in Lighthouse before release. No Lighthouse, Web Vitals, bundle-budget, or real-device benchmark was run, so no runtime performance claim is made.
- The Axios client has a 20-second timeout and auth-refresh handling. A timeout does not establish that a state-changing request failed; signup recovery and critical payment idempotency are handled at the application level. A universal retry is intentionally not enabled for non-idempotent operations.
- API rate limits include a global 600-request/15-minute limit and tighter authentication/admin limits, but the default store is local to each process. Use a shared store for multiple instances and validate `trust proxy`/client IP behavior at the deployed ingress.
- Mongoose schemas define indexes and pagination is used in selected list APIs. Connection-pool sizing, query plans, index application in production, backup/restore, and connection budget across replicas need operational validation.
- No load/stress test, production database exercise, backup restore, or memory-leak soak test was performed.

## Remediation performed in this audit

- Updated `Backend/package-lock.json` and `Frontend/package-lock.json` to resolve npm audit advisories; added the Backend `minimatch` override in `Backend/package.json` to avoid an incompatible transitive downgrade.
- Set `build.sourcemap: false` in `Frontend/vite.config.js`.
- Preserved existing application behavior; no `.env`, credentials, production data, deployment, or live payment was touched.

## Verification

| Check | Result |
|---|---|
| Backend test suite | 217/217 passed, including the three local HTTP tests that previously could not execute |
| Focused payment, webhook/refund, invoice, authorization, tax and inventory regression suite | 59/59 passed |
| Backend syntax | 277 JavaScript files passed |
| Frontend lint | Passed |
| Frontend production build | Passed with Vite 8.3.4; 2,661 modules transformed; zero `.map` files in `Frontend/dist` |
| Backend and frontend npm audit | Zero vulnerabilities at `--audit-level=low` |
| PhonePe Sandbox event | Not received; no UAT pass claimed |
| Load, production deployment, backup/restore and security penetration tests | Not performed |

See [TESTING_REPORT.md](TESTING_REPORT.md) for commands and detailed boundaries, and [PRODUCTION_LAUNCH_CHECKLIST.md](PRODUCTION_LAUNCH_CHECKLIST.md) for release gates.

## Remaining risks and launch gates

1. **PhonePe:** Configure Sandbox credentials/webhook in the provider dashboard, receive an actual event, validate authentication/status mapping, run the scenarios in `PHONEPE_SANDBOX_UAT.md`, and retain sanitized evidence.
2. **GST/legal:** Obtain written confirmation of seller identity/GSTIN, product-wise HSN/rates/effective dates, price basis, place of supply, charge/discount treatment and invoice timing. Implement and review product-wise tax snapshots before enabling production checkout/statutory issuance.
3. **Storage:** Configure private persistent invoice storage shared across API instances, then test access control, backup, restore, permissions and retention.
4. **Operations:** Verify production origins/TLS/cookies/proxy trust/secrets, shared rate limiting, Mongo connection budget/indexes/network restrictions, monitoring, alerts, backups, rollback and incident ownership.
5. **Testing:** Add frontend E2E coverage and run responsive/accessibility, load/concurrency, soak and security tests in a production-like staging environment.

**Decision:** Not production-ready until applicable business/legal approvals, provider UAT, storage/deployment controls and operational test gates are complete.
