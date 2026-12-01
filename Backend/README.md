# Nishree Attire API

The API is the existing Express, Mongoose and MongoDB backend for the Vite storefront. Run these commands from `Backend`.

For the repository's deployment findings and release steps, see the [deployment guide](../DEPLOYMENT_GUIDE.md). The root-level [project audit report](../PROJECT_AUDIT_REPORT.md) lists implementation status and production blockers.

## Local development

```powershell
npm.cmd run dev
```

Copy `.env.example` to `.env` and set `MONGO_URL`, `JWT_ACCESS_SECRET`, `RESEND_API_KEY`, and `EMAIL_FROM`. Google sign-in is enabled only when `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_CALLBACK_URL` are configured. Register the callback URL exactly in the Google Cloud OAuth client; locally it is `http://localhost:5000/api/v1/auth/google/callback`. In production, use the storefront proxy URL `https://www.nishree.in/api/v1/auth/google/callback` so the OAuth state cookie remains first-party. Keep the client secret on the backend, never in a `VITE_` variable. `RESEND_API_KEY` and the sender address are also backend-only. Production startup requires both Resend variables. Signup verification, Google sign-in verification, admin sign-in, password recovery, contact notifications, and transactional notifications use the centralized Resend HTTPS API service. Existing branded templates remain in place; `MAIL_LOGO_URL` and `SUPPORT_EMAIL` configure their optional branding/footer.

## Resend email setup and testing

1. Create a Resend account and generate a server-side API key with email-sending permissions from the [API Keys page](https://resend.com/api-keys). See the [Send Email API reference](https://resend.com/docs/api-reference/emails/send-email).
2. Put that key in `Backend/.env` as `RESEND_API_KEY`; configure `EMAIL_FROM=onboarding@resend.dev` for supported initial tests. The Resend test sender is restricted to your account's own address; sending to other recipients requires a verified domain and a sender at that domain. Do not commit `.env` or expose the key in frontend code.
3. For local work, run the backend from `Backend` with `npm.cmd run dev`. Use only a recipient allowed by your Resend account.
4. Automated email tests mock the Resend HTTPS request and do not send real messages. To send a deliberate staging test, configure `RESEND_DIAGNOSTIC_ENV=staging` and `RESEND_DIAGNOSTIC_TO` in the backend environment, then run `npm run resend:diagnose -- --send-test-email`. A successful API response means Resend accepted the request; it does not prove inbox delivery.
5. In production, add a domain you own in the Resend dashboard, publish the requested DNS records, wait for the domain to show as verified, and set `EMAIL_FROM` to an address at that verified domain (for example, `notifications@updates.example.com`). Store `RESEND_API_KEY` only in the backend deployment environment, such as Render, never in Vercel.
6. If admin login advances to OTP but no message arrives, Resend accepted the send request; this alone does not mean the recipient server delivered it. Check the displayed recipient and spam/promotions folders, then find the message ID from the backend `admin.otp.email.accepted` log in Resend Logs. For a Resend custom sending domain, compare the `resend._domainkey` TXT, `send` SPF TXT, and `send` MX records with the exact values shown in Resend. The sending MX should target Resend's `amazonses.com` feedback host and its SPF should authorize `amazonses.com`; do not replace root/inbound mail MX records. Check DMARC alignment if the receiving mailbox quarantines the message.
7. Run `npm run resend:diagnose-domain` to inspect the sender domain's public Resend DKIM, SPF, and return-path MX records. Domain verification still needs to be checked in Resend; a restricted send-only API key cannot query account-domain verification status.

The Free transactional plan currently includes 3,000 emails per month with a 100-email-per-day limit; both sent and received messages count against these quotas. It includes up to three verified domains and starts at a 10-requests-per-second team rate limit. Requests rejected with HTTP 429 or provider 5xx errors are retried by the existing notification worker with bounded backoff; permanent errors are not retried. See the [Resend quota documentation](https://resend.com/docs/knowledge-base/account-quotas-and-limits) and [pricing](https://resend.com/pricing) for current limits.

Troubleshooting:

- `RESEND_API_KEY_INVALID` (provider HTTP 401): create an active API key in the correct Resend account and update `RESEND_API_KEY` in the backend environment. Restart/redeploy the backend after changes.
- `RESEND_SENDER_REJECTED` (provider HTTP 403): `onboarding@resend.dev` is only suitable for sending to your own Resend account email. For customer OTPs, verify a domain you own in Resend and set `EMAIL_FROM` to an address at that domain (for example, `notifications@your-verified-domain.com`). A Gmail/Yahoo mailbox address is not a verified sending domain.
- `RESEND_REQUEST_REJECTED`: check the provider error in Resend's dashboard without exposing the API key; confirm the sender and recipient meet account restrictions.
- `RESEND_RATE_LIMITED`: reduce send volume and inspect the team's daily/monthly quota and request-rate limits.
- No request ID in logs: check backend network access to `https://api.resend.com` and the request timeout.
- Check the destination inbox and Resend message logs separately; an accepted request is not a delivery receipt.

Never put database, JWT, or provider credentials in a `VITE_` variable. Production frontend builds use a same-origin Vercel rewrite from `/api/*` to the Render API so browser refresh and guest-cart cookies remain first-party; set `FRONTEND_URL=https://www.nishree.in` for CORS. Local development uses `FRONTEND_URL=http://localhost:5173`.

Customer signup requires email OTP verification before an authenticated session is created. The existing `User.isEmailVerified` field defaults to `false`; signup verification codes expire after five minutes, are stored as keyed hashes, and allow at most five attempts. Other customer OTP purposes and admin OTPs retain their existing expiry policies. Resends are throttled, and `POST /api/v1/auth/register/resend-otp` accepts the verification challenge ID plus the account email and password. If signup times out or email delivery cannot be confirmed, retry signup with the same email and password: the unique email record prevents duplicate accounts, and an unverified account resumes its existing challenge or can request a new code. Signing in with valid credentials on an unverified account returns a verification-required response and challenge instead of creating a session; successful OTP verification marks the account verified. Protected customer API access tokens carry a verified-email claim, and session refresh also checks the database verification state. Google sign-in verifies Google's ID token on the backend and then requires a separate Resend email OTP before creating a customer session. Google users are matched by Google's verified email, and never receive admin privileges. Admin sign-in continues to require email OTP, and admin permissions are loaded from the active database role on protected requests. Password recovery uses a separate OTP followed by a one-time, expiring password-reset token. OTPs allow at most five attempts and are stored as keyed hashes.

Store policy content is managed through the authenticated Admin policy page and stored with the store settings record. Only published non-empty policy sections are shown to customers. Active checkout coupons are surfaced from the same eligibility data used by the server-side discount validator.

## PhonePe Standard Checkout

PhonePe is the existing online checkout gateway. The backend uses PhonePe's official Node SDK (`@phonepe-pg/pg-sdk-node`) and Standard Checkout; Cash on Delivery remains available. Run `npm.cmd install` from `Backend` after pulling dependency changes. Configure these values only in the backend deployment environment:

- Follow the root-level [PhonePe integration guide](../PHONEPE_INTEGRATION_GUIDE.md), [webhook setup guide](../PHONEPE_WEBHOOK_SETUP.md), and [production launch checklist](../PRODUCTION_LAUNCH_CHECKLIST.md) for dashboard configuration, Sandbox testing and Production activation.
- `PHONEPE_ENV`: `SANDBOX` for UAT or `PRODUCTION` only after PhonePe enables live processing.
- `PHONEPE_BASE_URL`: match the selected environment exactly: Sandbox `https://api-preprod.phonepe.com/apis/pg-sandbox`; Production `https://api.phonepe.com/apis/pg`. The SDK chooses its API host from `PHONEPE_ENV`; this setting is checked against the SDK's documented host and cannot redirect payment traffic to another host.
- `PHONEPE_CLIENT_ID`, `PHONEPE_CLIENT_SECRET`, and integer `PHONEPE_CLIENT_VERSION`: credentials issued for the same merchant environment selected by `PHONEPE_ENV`. Never reuse Sandbox credentials in Production or expose these values to the storefront.
- `PHONEPE_REDIRECT_URL`: the storefront return route, for example `https://www.nishree.in/payment/phonepe/return`. Production requires HTTPS. The backend appends the local payment reference; redirect parameters are never treated as proof of payment.
- `PHONEPE_WEBHOOK_AUTH_TYPE`: set to the authentication type actually selected for the dashboard webhook (`HMAC` or `SHA`).
- For `HMAC`, set `PHONEPE_WEBHOOK_CHECKSUM_KEY_ID` and `PHONEPE_WEBHOOK_CHECKSUM_SECRET` from the generated PhonePe Webhook ID and Checksum Secret Key. Do not substitute username/password values.
- For `SHA` only, set `PHONEPE_WEBHOOK_USERNAME` and `PHONEPE_WEBHOOK_PASSWORD` to the webhook credentials configured in the dashboard. The implementation uses PhonePe's documented `SHA256(username:password)` authorization value. Do not configure both modes as a fallback.

The existing webhook route is mounted at `/api/phonepe/webhook` (also `/api/v1/payments/phonepe/webhook`). Configure the dashboard with `https://<public-api-host>/api/phonepe/webhook` only after that deployed URL is reachable over HTTPS from outside your network. This repository confirms the route exists, but cannot verify that your deployed API host, TLS certificate, firewall, or PhonePe dashboard points to it. PhonePe's [webhook guide](https://developer.phonepe.com/payment-gateway/website-integration-2/api-reference/webhook) documents the HMAC key-ID/signature headers and SHA authorization mode. The receiver verifies authentication against the raw request body before parsing, re-queries order/refund status using PhonePe APIs, and idempotently records repeat deliveries.

The backend runs a scheduled PhonePe Order Status reconciliation batch when gateway configuration is complete. It queries active attempts that are old or past a stored provider expiry, uses a MongoDB per-payment lease, and records sanitized results in `PhonePeReconciliationLog`. A local expiry, pending/unknown response, or API error never marks payment failed or releases inventory. One-shot command: `npm.cmd run phonepe:reconcile`. Follow the root [Sandbox UAT procedure](../PHONEPE_SANDBOX_UAT.md); no actual provider event/UAT is claimed by local tests.

The official HMAC guide identifies the secret, key-ID/signature headers, and checksum comparison, but does not publish a concrete digest/output-encoding example. This backend retains the existing HMAC-SHA256 hexadecimal comparison; its local tests use generated signatures and do not prove compatibility with PhonePe's live signature. Confirm this exact HMAC format with a PhonePe Sandbox webhook delivery before enabling live checkout. Do not fall back to SHA credentials for an HMAC-configured dashboard.

The order amount comes from the saved server-side order, is converted to paise, and only the hosted checkout URL is returned. The customer return page queries the authenticated backend, which verifies status with PhonePe before confirming the order; pending and failed states remain visible in order history. Refund callbacks are verified with PhonePe before updating the existing `Refund`, `Payment`, and `Order` records. Provider secrets and webhook credentials must not be logged or placed in frontend environment variables.

Run backend tests with `npm.cmd test` from `Backend`; these use mocks and do not send payments or refunds. Before live enablement, run UAT with credentials issued for Sandbox, validate the deployed HTTPS webhook end-to-end, and verify completed/failed/pending payments, duplicate delivery, and refund events. Production credentials, merchant approval, deployment reachability, and PhonePe dashboard access are not available to automated local tests. The checked-in `.env.example` contains placeholders only; keep existing local credentials in the ignored `.env` and deployment secret store.

Production activation uses `PHONEPE_ENV=PRODUCTION` and `PHONEPE_BASE_URL=https://api.phonepe.com/apis/pg`, together with the production client credentials/version and an HTTPS `PHONEPE_REDIRECT_URL`. Use the separate Production credentials issued by PhonePe; do not promote Sandbox credentials. Configure the Production webhook authentication method in the dashboard and set only its matching credentials in the backend secret store.

Cash on delivery remains separate from online checkout: it creates no PhonePe payment, stays unpaid until an administrator records collection after delivery, and is subject to server-side eligibility checks. Existing Razorpay orders and references remain readable as historical records. An unpaid legacy Razorpay order may be switched to PhonePe when its customer retries; captured legacy payments are never charged again, and eligible legacy refunds use the existing admin-approved manual payout workflow.

Server-generated PDF downloads are available at `GET /api/v1/orders/:orderId/invoice.pdf` for the authenticated order owner and `GET /api/v1/admin/billing/invoices/:invoiceId/pdf` for an admin with `orders:read`. Files are stored outside public frontend assets; set `INVOICE_STORAGE_DIR` to private persistent storage for deployment. Current output is always a draft billing copy labeled **NOT A TAX INVOICE**; statutory invoice issue/download remains blocked. Generic tax defaults and inferred HSN data are unverified. Production order creation is blocked until the authorized business/accountant confirmation flag is explicitly set. See the [GST billing guide](../GST_BILLING_GUIDE.md) and [invoice system guide](../INVOICE_SYSTEM_GUIDE.md).

## Administrator setup

Create the RBAC roles and permissions, then create the first administrator:

```powershell
npm.cmd run seed:roles
npm.cmd run seed:admin
```

`seed:admin` reads `ADMIN_NAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` from the backend environment. It requires a password between 12 and 72 characters, hashes it with bcrypt, and does not change an existing administrator with the same email. Admin pages use the existing protected session and RBAC middleware.

## Customer support tickets

The authenticated customer API at `/api/v1/support-tickets` creates ticket numbers, lists the signed-in customer's requests, returns one owned ticket with its conversation, and accepts customer replies. Any linked order is checked against the signed-in customer. The authenticated admin API at `/api/v1/admin/support-tickets` lists and reads tickets; replying and changing a ticket status require `support.update`, while read access requires `support.read`. Run `npm.cmd run seed:roles` after deploying these permissions so the `super_admin` role receives the new support access. Customer support requests are also available in the Admin workspace under **Orders & care → Customer support**.

## Customer profile photos

Registration accepts an optional JPG, PNG or WebP profile photo (maximum 2 MB) and shows a local preview before account creation. After the account session is established, the photo is uploaded to the existing Cloudinary storage architecture. The account page supports changing or removing a photo; customers and Admin customer records use the saved URL. The API checks file size, MIME type and image signature.

Configure `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` on the backend to store photos. If Cloudinary is unavailable, account creation still completes and the customer is told they can upload later from their account page.

The authenticated admin workspace also includes **Homepage images**. It stores image metadata and ordering in MongoDB, and stores uploaded/replacement files in Cloudinary. The existing homepage artwork is seeded into MongoDB on the first homepage image request; its bundled image files live under `Frontend/public/homepage-images`. Uploads and replacements require the three Cloudinary environment variables above. Image management uses the admin `settings:read` and `settings:update` permissions.

Admin **Categories** accepts an optional JPG, PNG or WebP image upload (maximum 5 MB) when creating or updating a category. The protected category endpoints validate the file and store uploads in Cloudinary; omitting a replacement keeps the current category artwork. Replaced or deleted Cloudinary assets are cleaned up when possible, and cleanup failures are returned as warnings. Category image uploads require the three Cloudinary environment variables above.

## Product catalogue

```powershell
npm.cmd run --prefix ..\Frontend catalogue:generate
npm.cmd run seed:products -- --dry-run
npm.cmd run seed:products
```

The generator scans the product-detail text files and every image under `Frontend/src/assets/Products Images/`, deduplicates identical source sets and repeated photos, and creates a checked-in catalog of the documented products and categories. It preserves all product-detail text and publishes every distinct, optimized product image under `Frontend/public/product-images/`. Product galleries support up to 100 images, uploaded through the admin interface in batches of five. Run the generator again after changing the source documents or images.

The dry run validates the catalog without connecting to MongoDB. The normal seed upserts the sourced products, categories and gallery images without resetting existing inventory quantities. New product inventory records start at 10 and are marked as initially restocked, so the legacy seed-stock cleanup does not mistake them for the old zero-stock-migration candidates. It also archives the old `NIA-SAMPLE`, `NIA-PREVIEW` and `NIA-MODEL` sample products and hides obsolete sample categories; it does not delete database records or change existing stock.

To set the effective stock pool for every existing product to 10, first inspect the dry run, then explicitly apply it:

```powershell
npm.cmd run stock:set-10
npm.cmd run stock:set-10 -- --apply
```

The command is idempotent and does not create products. It sets each active variant's inventory to 10, or the product-level inventory to 10 when the product has no active variants; missing applicable inventory records are created. It aborts without updating stock if any targeted pool has more than 10 units reserved, because setting its total quantity to 10 would violate the inventory reservation invariant. The apply operation intentionally replaces existing quantities with 10, so review the dry-run pool counts and take a backup before applying it to production.

The product seed is an explicit CLI operation and is not run at server startup. To inspect old seed-created stock, run `npm.cmd run cleanup:seed-stock -- --dry-run` from this directory. It only reports product inventory matching the current catalogue and the original untouched seed signature (quantity 10, no reservations, no restock/admin marker, and unchanged creation/update timestamps). After reviewing every listed record, set those artificial quantities to zero with `npm.cmd run cleanup:seed-stock -- --apply --confirm-seed-stock-reset`. Inventory records are retained; this does not delete products, categories, or any customer/order data.

Other test identifiers in `testing/` are fixtures used by isolated tests, not records inserted into MongoDB by startup or seed scripts. To audit possible legacy records, use `mongosh` against the intended database and inspect these exact selectors before deleting anything:

```javascript
db.products.find({ sku: /^NIA-(SAMPLE|PREVIEW|MODEL)-/i }, { sku: 1, slug: 1, status: 1 });
db.categories.find({ slug: { $in: ["kanchipuram-silk-sarees", "banarasi-sarees", "silk-sarees", "cotton-sarees", "soft-silk-sarees", "organza-sarees", "chiffon-sarees", "georgette-sarees", "designer-festive-sarees"] } }, { slug: 1, name: 1, isActive: 1 });
db.orders.find({ orderNumber: "NIA-TEST" }, { orderNumber: 1, orderStatus: 1 });
db.returnrequests.find({ returnNumber: { $in: ["NIA-RET-1", "NIA-RET-2"] } }, { returnNumber: 1, order: 1, status: 1 });
db.exchangerequests.find({ exchangeNumber: /^(TEST|DUMMY|MOCK|DEMO|SEED)[_-]/i }, { exchangeNumber: 1, order: 1, status: 1 });
db.refunds.find({ $or: [{ refundNumber: { $in: ["NIA-REF-2026-1", "NIA-REF-TEST", "NIA-REF-GATEWAY"] } }, { phonepeMerchantRefundId: { $in: ["NIA-REF-TEST", "NIA-REF-GATEWAY"] } }] }, { refundNumber: 1, order: 1, status: 1 });
```

These are read-only candidate queries, not proof that matching documents are test data. Back up the database, verify each candidate and its references, then delete only reviewed `_id` values (for example, `db.orders.deleteMany({ _id: { $in: [ObjectId("...")] } })`). Do not delete all documents from a module or infer that a record is fake from its quantity/status alone.

### Explicit commerce-history purge

The guarded purge command below is destructive. It targets every document in the online and admin-entered order, payment, PhonePe webhook-event, return, exchange, refund, invoice, credit-note, shipping, shipping-label, and return/exchange-reservation collections. It preserves coupon usage/redemption records, support tickets, order notifications/logs, product reviews, sequence records, and user/product data. Some preserved records can still refer to deleted orders. The default mode is read-only and prints only the target host/database and document counts.

```powershell
npm.cmd run purge:commerce-history -- --dry-run
npm.cmd run purge:commerce-history -- --apply --confirm-prod-commerce-data-wipe --confirm-db=Nishree --confirm-host=nishreebackend.wfavf79.mongodb.net
```

Apply mode requires the explicit confirmation flag and exact database/host values printed by the dry run. All targeted collection deletions run sequentially in one MongoDB transaction; if the transaction is unavailable or fails, the purge aborts rather than falling back to partial deletes.

## Chatbot AI

See [CHATBOT.md](./CHATBOT.md) for the optional server-side OpenAI configuration and the FAQ fallback behavior.

## Checks

```powershell
npm.cmd run check
npm.cmd test
```

The unit suite mocks PhonePe and does not send live payment or refund requests. Use PhonePe Sandbox/UAT credentials and the publicly reachable authenticated webhook to validate the complete integration before enabling production processing.

## Resend diagnostics

`npm run resend:diagnose` reports only whether the backend key and sender are configured; it does not make a provider request or send mail. Sending a test requires explicit staging-only opt-in and a dedicated `RESEND_DIAGNOSTIC_TO` inbox as described above.
