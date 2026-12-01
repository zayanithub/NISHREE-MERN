# Invoice and Private PDF Guide

## Implemented technical behavior

- Server-generated PDFs use the invoice/order snapshot stored by the backend. No invoice PDF is generated in the browser by this backend flow.
- Customer endpoint: `GET /api/v1/orders/:orderId/invoice.pdf`. Customer authentication is required; the service queries the order by both order ID and authenticated user ID, then queries its invoice by the same order and owner. Foreign/missing orders and missing invoices return 404.
- Admin endpoint: `GET /api/v1/admin/billing/invoices/:invoiceId/pdf`. Admin authentication and the `orders:read` permission are required. The service verifies that the invoice points to an existing order/custom order and that ordinary order ownership matches the invoice record.
- PDFs are private attachments with `application/pdf`, `Cache-Control: private, no-store`, `nosniff`, and a sanitized filename. Express does not mount the storage directory as a static/public path.
- Default disk storage is `Backend/private/invoices/`, ignored by Git. `INVOICE_STORAGE_DIR` can point at an approved private persistent storage mount; it must not point into `Frontend/public`. The backend stores only a storage key, SHA-256, byte length, and generation timestamp in `Invoice.pdf`.
- PDF creation is atomic via a temporary file and rename. Re-downloading verifies the stored hash. A missing file is recreated from the invoice snapshot; a hash mismatch is surfaced as an error rather than silently served.
- New invoices default to `status: draft` and have no issued timestamp. Draft PDFs are prominently marked **DRAFT BILLING COPY - NOT A TAX INVOICE**, suppress GST/HSN/tax particulars, and show only recorded order totals/fees.
- The current built-in PDF font is ASCII-limited. If a document contains non-ASCII text, the PDF includes an explicit warning and renders unsupported characters as `?`; multilingual typography needs a reviewed embedded font before broad customer rollout.

## Legal issuance is deliberately not enabled

The current tax model still lacks verified product-wise HSN/rates, price basis, place-of-supply and immutable line tax breakdowns. The invoice issue event also has not been confirmed by the seller/accountant. Therefore:

- The application has no statutory invoice-issue endpoint or automatic invoice issuance event.
- Any non-draft/issued PDF request is rejected until product-wise tax particulars and issue timing are implemented and confirmed.
- Existing invoice numbers allocated during order creation are draft references only; do not treat them as statutory numbers. The current annual sequence is unique/atomic, but allocating it at draft creation is not the final legally reviewed issuance workflow.
- Do not set `taxConfigurationConfirmed` or `invoiceIssuanceConfirmed` until the business/accountant has supplied and approved the missing information.
- Do not retrofit existing production invoice/order records or files without an approved migration and backup.

## Storage and deployment requirements

Local filesystem storage is private to the API process, but many application hosts use ephemeral disks. Before deploying invoice PDFs:

1. Configure `INVOICE_STORAGE_DIR` to a private persistent volume or replace the storage adapter with private object storage.
2. Ensure the volume is not web-served, has least-privilege access, encryption/backup and retention policy, and is shared by all API instances if requests can land on different hosts.
3. Verify restore/recovery, access logging and retention with the deployment owner.
4. Do not expose signed/public object URLs or return a raw filesystem path.

No persistent deployment volume, backup target, object-storage account, or production data was configured in this work.

## Tests

`Backend/testing/test-invoice-pdf.mjs` verifies PDF structure/draft wording, owner-scoped customer lookup, missing/foreign order cases, admin relationship validation, issued-output blocking, and private storage metadata/hash persistence. These are local tests and do not establish deployment storage durability or legal compliance.

## Accountant/seller inputs still required

See `GST_BILLING_GUIDE.md` for the structured list: seller identity/GST registration, per-product HSN/rates/effective dates, price basis, place of supply, charge/discount treatment, issue timing, required particulars, sequence policy and adjustment handling.
