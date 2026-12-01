# PhonePe Standard Checkout Integration Guide

## Existing integration and API version

The backend uses the official Node package `@phonepe-pg/pg-sdk-node` and `StandardCheckoutClient` / `StandardCheckoutPayRequest`. This is **Standard Checkout API v2**, not the legacy V1 checksum flow. The SDK manages authentication internally from backend `PHONEPE_CLIENT_ID`, `PHONEPE_CLIENT_SECRET`, and `PHONEPE_CLIENT_VERSION`; this repository does not expose a custom OAuth token endpoint or frontend credentials.

Official reference: [PhonePe website Standard Checkout](https://developer.phonepe.com/payment-gateway/website-integration/standard-checkout/api-integration/api-integration-website). The page lists OAuth token, `/checkout/v2/pay`, `/checkout/v2/order/{merchantOrderId}/status`, `/payments/v2/refund`, and `/payments/v2/refund/{merchantRefundId}/status`. The SDK wraps those operations.

## Existing request flow

1. Authenticated customer creates an order through `POST /api/v1/orders`. Product price, stock and order total are calculated server-side.
2. Frontend calls `POST /api/v1/payments/phonepe/order` with `{ "orderId": "..." }` and an `Idempotency-Key`. No amount from the browser is accepted.
3. Backend reads the saved order total, converts rupees to paise, creates a unique merchant order ID, calls the SDK, stores the attempt and returns only the hosted redirect URL.
4. PhonePe redirects to `PHONEPE_REDIRECT_URL?paymentId=...`. The frontend route is `/payment/phonepe/return`; that URL is not proof of payment.
5. Authenticated frontend polls `GET /api/v1/payments/phonepe/:paymentId/status`. Backend calls PhonePe Order Status and verifies merchant reference, provider order reference, state, amount and transaction details before updating local payment/order records.
6. Retry creates a new idempotency key and remains subject to server-side order/payment eligibility checks.

The webhook is a second server-to-server notification path; see `PHONEPE_WEBHOOK_SETUP.md`.

## Environment separation

Set all values on the **backend only**:

| Mode | `PHONEPE_ENV` | `PHONEPE_BASE_URL` |
|---|---|---|
| Sandbox | `SANDBOX` | `https://api-preprod.phonepe.com/apis/pg-sandbox` |
| Production | `PRODUCTION` | `https://api.phonepe.com/apis/pg` |

The backend validates that the configured base URL matches the SDK environment. Use the `CLIENT_ID`, `CLIENT_SECRET`, and `CLIENT_VERSION` issued for that same environment. Never copy Sandbox values to Production or use a `VITE_` variable for a secret.

Set `PHONEPE_REDIRECT_URL` to the storefront's payment return page. Production requires a public HTTPS origin. It must not be a localhost URL.

## API endpoints in this repository

- `POST /api/v1/orders` — create a server-priced order.
- `POST /api/v1/payments/phonepe/order` — initialize/reuse checkout; authenticated customer.
- `GET /api/v1/payments/phonepe/:paymentId/status` — authenticated server-side status verification.
- `POST /api/phonepe/webhook` — public provider callback; authenticated by the configured webhook method. An alternate mount is `/api/v1/payments/phonepe/webhook`.
- `POST /api/v1/admin/refunds/returns/:returnRequestId` — create eligible return refund (admin permission).
- `PATCH /api/v1/admin/refunds/:refundId/approve` — approve refund.
- `POST /api/v1/admin/refunds/:refundId/process` — submit/complete approved refund workflow.
- `POST /api/v1/admin/refunds/:refundId/verify-phonepe` — query PhonePe refund status.

## Error, retry and reconciliation behavior

- Pending remains pending; only PhonePe Order Status `COMPLETED` with a completed transaction can be marked captured.
- A provider failure is stored as failed; the customer can retry from the payment status page.
- Duplicate idempotency keys and active attempts are guarded in the database/service.
- Delayed callback can be reconciled by the authenticated customer status endpoint, the authenticated webhook path, or the scheduled reconciliation worker.
- The worker checks active `created`/`pending`/`authorized` PhonePe attempts older than five minutes or past a stored provider expiry, queries PhonePe Order Status, and uses a MongoDB per-payment lease. `npm run phonepe:reconcile` runs one batch; the backend process also schedules batches when PhonePe gateway configuration is complete.
- A local expiry is only a reason to query the provider. PENDING, unknown and API-error responses do not mark payments failed and do not release inventory. Verified failed attempts remain retryable. Cancellation is blocked while any matching payment attempt remains unresolved; inventory is released only through the existing guarded order cancellation path after no unresolved attempt remains.
- Each reconciliation outcome is recorded in `PhonePeReconciliationLog`; logs contain IDs, provider state, outcome and a sanitized error code, not credentials or callback bodies. The scheduler has source-level tests but has not been run against PhonePe Sandbox.

## Sandbox/UAT verification

Use the PhonePe Sandbox credentials and test dashboard mode. Follow `PHONEPE_SANDBOX_UAT.md` to verify successful, failed, pending, abandoned/refresh, retry, duplicate webhook, invalid webhook auth, incorrect amount rejection, delayed webhook, reconciliation and refund paths. Verify a callback against the deployed public HTTPS URL, not only local unit mocks.

Production activation steps are in `PRODUCTION_LAUNCH_CHECKLIST.md`. A successful local test is not evidence that merchant credentials, OAuth token refresh, hosted checkout or provider callbacks are enabled.
