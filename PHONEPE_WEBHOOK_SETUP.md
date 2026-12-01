# PhonePe Webhook Setup

**Official reference checked:** [PhonePe Webhook Handling](https://developer.phonepe.com/payment-gateway/website-integration-2/api-reference/webhook).

## Endpoint

Configure the canonical public URL:

```text
https://<public-api-host>/api/phonepe/webhook
```

The backend also mounts `/api/v1/payments/phonepe/webhook`. Pick one URL and keep it consistent in PhonePe Dashboard and deployment monitoring. The listener must be reachable over public HTTPS with a valid TLS certificate. The webhook route is intentionally unauthenticated by customer JWT; PhonePe webhook authentication is checked in the handler.

## Dashboard steps (PhonePe performs these; not changed by this repository)

1. Sign in to the PhonePe Business Dashboard.
2. Set **Test Mode ON** for Sandbox or **OFF** for Production, matching the API credentials in the backend.
3. Open **Developer Settings → Webhook → Create Webhook**.
4. Enter the public URL above, select the supported events below, and provide a description.
5. Select one authentication method and configure the corresponding backend secrets below.
6. Save the webhook and securely record its generated/configured credentials in the backend secret store.
7. Repeat separately for Production after UAT/merchant approval. Do not reuse Sandbox credentials.

These menu labels and behavior are from PhonePe's current webhook guide; dashboard access is required and was not available during this code audit.

## Authentication (choose the configured method)

### HMAC

- PhonePe generates a **Checksum Secret Key** and **Webhook ID** for the HMAC webhook.
- Backend environment: `PHONEPE_WEBHOOK_AUTH_TYPE=HMAC`, `PHONEPE_WEBHOOK_CHECKSUM_KEY_ID=<Webhook ID>`, `PHONEPE_WEBHOOK_CHECKSUM_SECRET=<Checksum Secret Key>`.
- PhonePe supplies `x-phonepe-checksum-key-id` and `x-phonepe-checksum-signature` headers. The backend captures the raw request body and compares an HMAC-SHA256 digest using timing-safe comparison.
- Do not send the secret to the frontend, log it, or use credentials from a different environment.
- Repository tests generate their own digest and do **not** prove that the configured PhonePe merchant generates the exact encoding expected by the code. Confirm with real Sandbox delivery before production.

### SHA / username-password

- Configure the username and password on the webhook in the dashboard.
- Backend environment: `PHONEPE_WEBHOOK_AUTH_TYPE=SHA`, `PHONEPE_WEBHOOK_USERNAME`, and `PHONEPE_WEBHOOK_PASSWORD`.
- PhonePe's guide specifies SHA-256 of `username:password` in the Authorization header. The backend computes and timing-safely compares that value.
- Do not configure both modes as a fallback. The backend must match the one selected in the dashboard.

## Events

PhonePe's current guide lists:

- `checkout.order.completed`
- `checkout.order.failed`
- `pg.order.completed`
- `pg.order.failed`
- `pg.transaction.authorized`
- `pg.refund.completed`
- `pg.refund.failed`

Subscribe only to the events required by this integration. The receiver uses `event`, validates local IDs/amounts, and queries PhonePe Order Status or Refund Status before changing local payment/refund state. A webhook event or browser redirect alone is not sufficient to mark a payment successful.

## Acknowledgement, persistence and retries

The handler records an authenticated event before processing, uses a unique event key to avoid repeating an identical notification, and returns HTTP 200 after successful processing. Processing failure returns an error so delivery can retry. PhonePe asks listeners to acknowledge promptly (the guide says within 3–5 seconds); this receiver performs provider status reconciliation synchronously, so measure latency on the deployed endpoint and implement a durable queue if it regularly approaches the limit. Do not return 2xx before an event is safely persisted.

## Testing procedure

1. Deploy the API to a reachable HTTPS Sandbox URL.
2. Configure Sandbox mode and Sandbox webhook credentials.
3. Trigger test successful and failed checkouts and the supported refund events.
4. Inspect event records without exposing payload credentials; confirm payment/refund amount and provider status are matched.
5. Replay a notification to verify idempotency; submit an invalid signature and confirm rejection.
6. Verify a delayed event via Order Status/Refund Status and check the API's 2xx/4xx/5xx response and delivery logs in the PhonePe dashboard.
7. Repeat with production URL/credentials only after UAT sign-off. Never use a real payment merely as a code test without explicit authorization.

## Manual configuration checklist

- [ ] Production/Sandbox environment mode agrees with the backend environment.
- [ ] Public URL and TLS work from outside the merchant network.
- [ ] Selected authentication type and exact credentials match backend secret store.
- [ ] Required events are selected.
- [ ] Sandbox test and callback-delivery evidence is retained.
- [ ] Production webhook is configured separately after merchant approval.
