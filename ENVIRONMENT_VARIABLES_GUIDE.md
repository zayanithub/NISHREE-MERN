# Environment Variables Guide

Reference: `Backend\.env.example`. The actual `Backend\.env` is local secret configuration and must remain unshared/uncommitted.

## Backend runtime and database

| Variable | Purpose | Handling |
|---|---|---|
| `NODE_ENV` | Runtime mode | Set to `production` for deployed API |
| `PORT` | API listening port | Hosting platform may supply/override |
| `MONGO_URL` | MongoDB connection string | Secret; production DB user/network scope required |
| `JWT_ACCESS_SECRET` | Signs access tokens | High-entropy secret; rotate with session plan |
| `JWT_ACCESS_EXPIRES_IN` | Access token lifetime | Non-secret setting |
| `JWT_REFRESH_EXPIRES_IN` | Refresh token lifetime | Non-secret setting |
| `FRONTEND_URL` | CORS allowed storefront origin | Exact scheme/host; no trailing wildcard |
| `PUBLIC_API_URL` | Public API base used for external callbacks | Public URL, HTTPS in production |
| `COOKIE_SAME_SITE` | Cookie SameSite policy | Match cross-origin deployment and HTTPS |

## OAuth, media and email (backend only)

| Variable | Purpose |
|---|---|
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL` | Google OAuth; secret stays server-side |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Managed image storage; API secret stays server-side |
| `RESEND_API_KEY`, `EMAIL_FROM` | Transactional email; sender domain must be verified |
| `SUPPORT_EMAIL`, `MAIL_LOGO_URL` | Optional support/branding configuration |

## PhonePe (backend only)

| Variable | Purpose |
|---|---|
| `PHONEPE_ENV` | `SANDBOX` or `PRODUCTION` |
| `PHONEPE_BASE_URL` | Must match environment: sandbox `https://api-preprod.phonepe.com/apis/pg-sandbox`; production `https://api.phonepe.com/apis/pg` |
| `PHONEPE_CLIENT_ID`, `PHONEPE_CLIENT_SECRET`, `PHONEPE_CLIENT_VERSION` | Credentials for that exact merchant environment |
| `PHONEPE_REDIRECT_URL` | Storefront return URL; public HTTPS in Production |
| `PHONEPE_WEBHOOK_AUTH_TYPE` | Exactly `HMAC` or `SHA`, matching dashboard configuration |
| `PHONEPE_WEBHOOK_CHECKSUM_KEY_ID`, `PHONEPE_WEBHOOK_CHECKSUM_SECRET` | HMAC webhook's Webhook ID and Checksum Secret Key |
| `PHONEPE_WEBHOOK_USERNAME`, `PHONEPE_WEBHOOK_PASSWORD` | SHA webhook credentials; only for SHA mode |

## Separation and secret handling

- Configure independent values for local, Sandbox/UAT and Production. Do not combine production keys with sandbox URLs.
- Never create `VITE_PHONEPE_*`, `VITE_MONGO_URL`, `VITE_JWT_*`, or frontend variables containing secrets.
- Set deploy values in Render's backend environment and only public non-secret config in Vercel.
- Never print `.env`, provider secrets, webhook authorization values, JWTs or full database URIs to logs.
- Use secret rotation and access review after employee/vendor changes or suspected disclosure.

## Business configuration not represented as deploy secrets

Seller GSTIN/address, per-product HSN/GST rate, tax-inclusive/exclusive price mode and invoice rules belong in validated business/admin data and must be approved by the seller/accountant. They are currently incomplete/unsafe defaults; see `GST_BILLING_GUIDE.md`.
