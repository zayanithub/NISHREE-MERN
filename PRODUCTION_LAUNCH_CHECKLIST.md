# Production Launch Checklist

## Completed and locally verified

- [x] Frontend lint and production build passed locally; production build emitted zero `.map` files.
- [x] Backend syntax check passed for 277 JavaScript files.
- [x] Backend suite passed: 217/217, including the three previously blocked loopback HTTP tests.
- [x] Focused PhonePe, webhook, inventory, tax-gate, invoice PDF and authorization tests passed: 59/59, including retry after provider-confirmed failure.
- [x] Backend and frontend `npm audit --audit-level=low` reported zero vulnerabilities after lockfile updates.
- [x] Production source maps are disabled in Vite configuration.
- [x] Private server-generated draft PDF routes/storage metadata are implemented; drafts are explicitly not tax invoices.
- [x] PhonePe status reconciliation, per-payment worker lease, outcome logs and one-shot command are implemented and covered by mocks.
- [x] Production customer/custom-order creation is blocked until tax configuration is explicitly confirmed.
- [x] No `.env` edit, credential creation/exposure, production-data modification, deployment, or real payment/refund was performed.

## Implemented but not externally verified

- [ ] PhonePe Order Status and webhook reconciliation against an actual Sandbox merchant account.
- [ ] Webhook HMAC/SHA authentication format/headers against an actual PhonePe Sandbox delivery.
- [ ] Scheduled worker/one-shot operation against the deployment database and real provider responses.
- [ ] Private PDF storage durability, multi-instance sharing, file permissions, backup/restore and retention on the target host.
- [ ] Database index creation/validation and rollout compatibility for new `Payment`, `Invoice`, `TaxSettings` and reconciliation-log fields.
- [ ] Production environment configuration, secret-store review, health monitoring and release rollback.

## Waiting for accountant/business confirmation

- [ ] Confirm legal seller name, business address, state, GST registration status and GSTIN.
- [ ] Approve HSN/rate/effective date for every product/SKU; no product-name inference.
- [ ] Approve tax-inclusive/exclusive pricing, discount and rounding behavior.
- [ ] Approve place-of-supply rules and intra-state/inter-state treatment.
- [ ] Approve shipping, COD, platform-fee and other charge tax treatment.
- [ ] Confirm invoice issue event for goods dispatch/supply, including COD and cancellations.
- [ ] Confirm invoice statutory particulars, numbering series/financial-year reset, credit/debit note and retention policies.
- [ ] Complete product-wise tax snapshot and legally reviewed statutory invoice renderer/issue workflow.
- [ ] Keep `taxConfigurationConfirmed=false` and `invoiceIssuanceConfirmed=false` until all applicable approvals are documented.

## Waiting for PhonePe dashboard configuration

- [ ] Confirm Sandbox merchant onboarding and Sandbox-only credentials in the protected backend secret store.
- [ ] Configure exactly one public HTTPS webhook URL: `https://<sandbox-api-host>/api/phonepe/webhook`.
- [ ] Configure the selected HMAC or SHA authentication method and matching Sandbox credentials; do not configure fallback credentials.
- [ ] Subscribe to supported checkout and refund events listed in `PHONEPE_SANDBOX_UAT.md`.
- [ ] Verify endpoint reachability/TLS and PhonePe Dashboard delivery configuration.
- [ ] Configure a separate Production webhook and credentials only after Sandbox sign-off and explicit production authorization.

## Waiting for manual UAT

- [ ] Run successful, failed, pending, expired-local-timer, delayed-success, retry, duplicate webhook, invalid auth, amount mismatch and refund scenarios using Sandbox only.
- [ ] Confirm PENDING/unknown/provider errors never release stock or mark an order failed.
- [ ] Confirm provider-verified failure and safe cancellation release reserved stock at most once.
- [ ] Confirm concurrent checkout cannot reserve more than available inventory.
- [ ] Verify duplicate/delayed events, final order/payment state and inventory movement in the test database.
- [ ] Record sanitized event IDs, provider status, timestamps, HTTP codes/latency and reviewer sign-off; do not record credentials/personal data.
- [ ] Do not claim UAT passed until a real PhonePe Sandbox event is received and verified.

## Previously blocked backend HTTP tests — now passing

The local sandbox previously prevented Node `fetch()` requests to its own ephemeral `127.0.0.1` Express listeners. All three now pass in the latest full suite:

- `test-anonymous-refresh.mjs` — customer/admin refresh with missing cookies.
- `test-auth-middleware.mjs` — payment setup rejects missing access token.
- `test-production-hardening.mjs` — readiness endpoint response.

They can be rerun from the `Backend` directory:

```powershell
node --test testing/test-anonymous-refresh.mjs testing/test-auth-middleware.mjs testing/test-production-hardening.mjs
npm.cmd test
```

No global sandbox security setting or application/test workaround was used. See `TESTING_REPORT.md` for commands and detailed results.

## Remaining deployment tasks

- [ ] Choose/configure private persistent PDF storage and verify backups/restore.
- [ ] Apply/verify MongoDB schema indexes and monitor reconciliation logs/worker health.
- [ ] Configure backend/frontend origins, HTTPS, cookies, CORS, secrets, email sender and media storage in the deployment secret/config stores.
- [ ] Verify DNS/TLS, frontend API rewrite, Render health/readiness, database access restrictions, observability and alerting.
- [ ] Run frontend responsive/accessibility smoke tests and production-like concurrency/load tests.
- [ ] Complete deployment runbook, rollback plan and incident contact ownership.

## Go/no-go

**Not production-ready.** Do not enable live PhonePe processing or statutory invoices until all applicable business, PhonePe, manual UAT, storage, deployment and operational checks above are complete. No live payments, real refunds or deployment are authorized by this checklist.
