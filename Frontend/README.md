# Nishree Attire storefront

This Vite application is the customer storefront for the existing Nishree Attire Express API. The UI uses the local saree and atelier images in `src/assets`; production product data, cart pricing, coupons, customer accounts and order states come from the backend.

For the repository's deployment findings and release steps, see the [deployment guide](../DEPLOYMENT_GUIDE.md). The root-level [project audit report](../PROJECT_AUDIT_REPORT.md) lists implementation status and production blockers.

## Run locally

From `Frontend`, run:

```powershell
npm.cmd run dev
```

This command checks the API health endpoint, starts the backend from `../Backend` if needed, waits until its database is connected, and then starts Vite. Stop it with Ctrl+C to stop any processes it started. If the API is already healthy, it is reused and is not stopped with Vite. The proxy defaults to `http://127.0.0.1:5000`; set `VITE_BACKEND_URL` in the frontend environment to use a different API origin. The backend's `FRONTEND_URL` should be `http://localhost:5173` when requests bypass the Vite proxy.

`VITE_API_BASE_URL` is browser-visible and must contain an API origin/path only; never put credentials or private keys in a `VITE_` variable. Production builds use `/api/v1` and the Vercel rewrite in `vercel.json` proxies `/api/*` to the Render API, keeping refresh and guest-cart cookies first-party on `www.nishree.in`. The Vercel rewrite also serves the generated sitemap at `/sitemap.xml`. Keep the Vercel project root set to `Frontend` so these rewrites are applied. Set backend `FRONTEND_URL=https://www.nishree.in`; direct cross-origin API clients also require CORS. Local development uses the Vite `/api` proxy and backend `FRONTEND_URL=http://localhost:5173`. Resend credentials and email sending are backend-only; an email provider outage does not prevent the API from starting.

## Checks

```powershell
npm.cmd run lint
npm.cmd run build
```

The frontend package does not define a unit-test script. See [API_INTEGRATION.md](./API_INTEGRATION.md) for the verified backend contracts and integration boundaries.

## Product catalogue and photography

Run `npm.cmd run seed:products -- --dry-run` and then `npm.cmd run seed:products` from `../Backend` to sync the curated 475-product catalogue and its 12 categories. New inventory records start at zero and must be stocked in Admin before products can be ordered. The storefront loads categories and products from the backend API; it does not fall back to this seed catalogue. Read [the backend setup notes](../Backend/README.md) for seed behavior and admin setup.

The homepage opens with a short, reduced-motion-aware Nishree Attire wordmark reveal. The earlier Saree Reveal gallery and its feature-only asset helper have been removed.

## Saree collections

The product catalogue is generated from every product-detail document and image under `src/assets/Products Images/`. All product text and distinct source photos are retained; identical duplicate product sets and photos are deduplicated. Run `npm run catalogue:generate` after changing those source assets; the generated `src/data/sareeCatalogue.json` is the backend seed source, and optimized gallery images are written to `public/product-images/`. The storefront collection routes and category metadata use live backend category data; add categories through the generator's category and product mappings, then sync them with the explicit backend seed command.

The collection template reuses the storefront product cards and product-list API. Product filters and pagination remain URL-backed; the API supports featured/newest/name/price sorting and in-stock/out-of-stock filtering.
