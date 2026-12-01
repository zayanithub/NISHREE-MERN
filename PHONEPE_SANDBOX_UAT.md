# PhonePe Sandbox UAT

## Status

**Not externally verified.** Local mocked tests passed, but no PhonePe Sandbox callback was received during this work. Do not treat this document or the local test results as Sandbox/UAT sign-off. No credentials were generated or added.

## Backend configuration

Configure these values in a protected **backend** Sandbox environment only. Do not add them to `.env` in this task, frontend variables, source control, logs, or issue comments.

| Setting | Sandbox value/source |
|---|---|
| `PHONEPE_ENV` | `SANDBOX` |
| `PHONEPE_BASE_URL` | `https://api-preprod.phonepe.com/apis/pg-sandbox` |
| `PHONEPE_CLIENT_ID` | Sandbox merchant dashboard |
| `PHONEPE_CLIENT_SECRET` | Sandbox merchant dashboard |
| `PHONEPE_CLIENT_VERSION` | Sandbox merchant dashboard |
| `PHONEPE_REDIRECT_URL` | Public HTTPS storefront payment-return route |
| `PHONEPE_WEBHOOK_AUTH_TYPE` | The single method selected for the dashboard webhook: `HMAC` or `SHA` |
| `PHONEPE_WEBHOOK_CHECKSUM_KEY_ID` / `PHONEPE_WEBHOOK_CHECKSUM_SECRET` | HMAC mode only; exact Sandbox webhook ID and checksum secret |
| `PHONEPE_WEBHOOK_USERNAME` / `PHONEPE_WEBHOOK_PASSWORD` | SHA mode only; exact credentials configured for that Sandbox webhook |

Never configure both webhook methods as fallback. PhonePe API and webhook credentials are separate configuration values. Keep them in the hosting provider's secret store and restrict access.

## Webhook configuration

Configure one public HTTPS callback URL:

```text
https://<sandbox-api-host>/api/phonepe/webhook
```

The additional route `/api/v1/payments/phonepe/webhook` exists, but do not register both unless a concrete dashboard requirement calls for it. The route has no customer JWT requirement; it authenticates PhonePe using the configured HMAC or SHA method against the raw request handling path before processing. The endpoint must be reachable from PhonePe over valid HTTPS.

Subscribe to the events supported by this integration:

- `checkout.order.completed`
- `checkout.order.failed`
- `pg.order.completed`
- `pg.order.failed`
- `pg.transaction.authorized`
- `pg.refund.completed`
- `pg.refund.failed`

The handler persists an authenticated event, uses its deduplication key, and verifies payment/refund state with PhonePe before applying changes. A browser redirect or callback body alone is not proof of payment. Confirm exact event availability and authentication headers in the merchant dashboard for the account before enabling delivery.

## Order Status API and reconciliation

- Customer return/status checks call the SDK `getOrderStatus(merchantOrderId, true)` operation.
- Webhook payment events re-query the same PhonePe Order Status API before updating a payment/order.
- The scheduled reconciliation worker checks active PhonePe attempts older than five minutes or past a stored provider expiry. It never interprets a local timer as a failed payment.
- `PENDING`, unknown state, amount/reference mismatch, or provider API error must not mark the order paid or failed and must not release stock.
- A provider-verified `FAILED` response makes that payment attempt retryable. Stock remains reserved while an order is open for retry. Cancellation is blocked while a payment attempt remains unresolved.
- Reconciliation outcomes are recorded in `PhonePeReconciliationLog`; inspect only sanitized outcome/state/error-code fields.
- One-shot command from `Backend`:

```powershell
npm.cmd run phonepe:reconcile
```

This command requires a reachable MongoDB and the configured Sandbox PhonePe SDK credentials. Running it with real credentials makes read-only status API requests; it does not initiate a payment.

## Sandbox test sequence

Use only PhonePe's Sandbox test instruments and a non-production test order:

1. Verify the backend reports `SANDBOX`, the redirect URL is public HTTPS, and the dashboard webhook URL/auth method/events match the backend secret configuration.
2. Start a test checkout and verify the backend amount is derived from the saved order, not a browser-supplied amount.
3. Exercise a successful payment. Verify the backend Order Status response is `COMPLETED`, the transaction reference and amount match, the order becomes paid/confirmed once, and repeated status checks do not duplicate processing.
4. Exercise a failed payment. Verify `FAILED` is provider-confirmed, the order remains unpaid, the attempt becomes inactive, and a new idempotency key supports retry.
5. Leave a test payment pending beyond the local age/expiry threshold. Run `npm.cmd run phonepe:reconcile`; verify it queries Order Status, leaves PENDING unresolved, and retains stock.
6. Exercise a delayed successful payment: leave it pending, then complete it in Sandbox and deliver/re-run status reconciliation. Verify the order becomes paid once and a later stale failure callback cannot downgrade it.
7. Cancel a test order only after all payment attempts have a verified terminal state. Verify cancellation releases reserved inventory once; repeat cancellation and verify no second release.
8. Replay an identical authenticated webhook and send an invalid-auth webhook. Verify the duplicate is acknowledged without reprocessing and invalid authentication is rejected.
9. Verify mismatched amount/order references and unknown provider states do not change payment/order/inventory state.
10. Create and verify a Sandbox refund. Confirm the refund callback is authenticated and the refund status is re-queried from PhonePe before local completion.
11. Record sanitized dashboard event IDs, timestamps, HTTP status/latency, test order/payment IDs, final provider states and reviewer sign-off. Do not record credentials, full payloads or customer personal data.

## Evidence and outstanding manual work

- [ ] Public Sandbox endpoint and TLS verified from outside the application host.
- [ ] Dashboard webhook authentication and event subscriptions saved.
- [ ] A real PhonePe Sandbox event was received and its authentication/status mapping verified.
- [ ] Successful, failed, pending, delayed completion, retry, duplicate delivery, amount mismatch and refund scenarios passed.
- [ ] Reconciliation worker/one-shot operation and stock reservation behavior verified against Sandbox plus the deployment database.
- [ ] PhonePe merchant/UAT reviewer sign-off retained.
- [ ] Separate Production credentials and webhook configured only after Sandbox sign-off.

No item above is marked complete by local mocks. Production activation and any real payment remain outside this task and require explicit authorization.
