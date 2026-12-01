# Deployment Guide

## Detected deployment shape

The repository is a Vite/React frontend and Express/Mongoose API. `Frontend\vercel.json` currently rewrites `/api/*` to a Render hostname and `/sitemap.xml` to the API. Backend README also describes Vercel frontend + Render API + MongoDB. This is the best-evidenced existing approach; confirm the target accounts/domains before deploying. No deployment was performed.

## Components

1. **Frontend:** deploy `Frontend` as a Vercel project. Build command: `npm run build`; output: `dist`. Confirm Vercel root directory and rewrite destination are the intended API.
2. **Backend:** deploy `Backend` as a Node 20+ web service on Render. Start command: `npm start`; health endpoint: `/api/health` (also `/api/ready`). Configure environment variables in Render's secret environment, not source files.
3. **Database:** use a production MongoDB Atlas deployment with a dedicated database user, least privilege, restricted network/IP access, TLS and automated backups. Test restore before launch.
4. **Images:** use existing Cloudinary integration for managed uploads. Store Cloudinary secrets only in backend environment. Confirm retention and deletion policy.
5. **Email:** use Resend with a verified sender domain, SPF/DKIM/DMARC and backend-only API key.

## Domain, DNS and HTTPS

- Point the storefront custom domain to Vercel using the DNS records Vercel currently supplies.
- Keep the API on its Render hostname or configure an API subdomain according to Render's current custom-domain instructions.
- Ensure both origins have valid HTTPS certificates before Production PhonePe activation.
- Match `FRONTEND_URL` to the actual browser origin; configure the Vercel `/api/*` rewrite to the exact API hostname.
- Test browser preflight/CORS and cookie behavior on the final domains. Do not use wildcard credentialed CORS.
- Configure PhonePe Production redirect and webhook URLs to the deployed HTTPS storefront/API endpoints only after UAT approval.

## Environment isolation

- Keep separate Vercel/Render preview, Sandbox/UAT and Production settings.
- Sandbox must use Sandbox PhonePe credentials and API host; Production must use Production values. Never share credentials.
- Keep MongoDB, JWT, PhonePe, webhook, Cloudinary and Resend secrets out of frontend build variables, logs and Git.
- See `ENVIRONMENT_VARIABLES_GUIDE.md` for the backend variable inventory.

## Logging and operations

- Use the existing health/readiness endpoints and notification workers; add platform uptime/latency/error alerts, payment reconciliation alerts, webhook failure alerts and database capacity alerts.
- Redact credentials, tokens, signatures, raw callback bodies and payment/customer sensitive fields.
- Retain application logs and webhook event records under a documented retention policy.
- Configure MongoDB automated backups and periodically perform a restore test.
- Monitor deployed health after every release; use backward-compatible database changes and a rollback plan.

## Release caveats

- Existing Vercel rewrite currently names `nishree-mern.onrender.com`; verify ownership/current production target before release.
- No live infrastructure, DNS, production database or merchant settings were changed.
- Complete GST/invoice readiness and PhonePe UAT first. Deployment success alone does not establish financial or statutory correctness.
