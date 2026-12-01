# GST Billing Guide

## Status: accountant/business confirmation required

The current order totals are **not verified product-wise GST calculations**. Do not rely on order records, draft PDFs, admin reports, or local tests for GST returns or statutory invoices.

The legacy tax model still contains fallback values (including a generic rate, seller-state default and category-level HSN strings). They are not represented as approved tax facts. New confirmation flags default to `false`; production customer and custom-order creation is rejected with HTTP 503 until the authorized business/accountant confirmation flag is explicitly set. Do not set it until the values below are confirmed. The invoice-issuance confirmation is separate and also defaults to `false`.

The admin tax-settings API accepts `taxConfigurationConfirmed` and `invoiceIssuanceConfirmed` booleans. These are business attestations, not automatic validation of GST law. `invoiceIssuanceConfirmed` cannot be set true unless tax configuration is also confirmed. No confirmation was made during this task.
Changing seller/tax/charge inputs resets the relevant confirmation flags unless the authorized administrator explicitly re-confirms them in that same update.

## Missing information to obtain in writing

| Information | Required confirmation |
|---|---|
| Seller identity | Legal name, principal business address, state, GST registration status, effective date and authorized GSTIN (if registered) |
| Product classification | Per-SKU/product HSN, product description/classification rationale, applicable GST rate and effective date; do not infer from names/categories |
| Price basis | Whether each catalog price is GST-inclusive or GST-exclusive; approved discount/taxable-value and rounding rules |
| Place of supply | Seller location, customer destination rules, intra-state/inter-state decision and treatment of special cases |
| Charges | Tax treatment and taxable-value inclusion for shipping, COD, platform fees, discounts and any other charges |
| Invoice timing | The legally appropriate invoice issue event for this goods/shipping/dispatch workflow, including COD and cancellations |
| Invoice particulars | Accountant-reviewed required particulars, seller/buyer fields, numbering series and financial-year reset policy |
| Adjustments | Return/cancellation/refund treatment, credit/debit note requirements, tax reversal, reporting and record-retention rules |

No values above were invented or approved by this implementation.

## Current safeguards and limitations

- Production order creation is gated by `taxConfigurationConfirmed`; the field defaults to false. Development and automated tests retain existing calculation behavior so local checkout fixtures continue to work.
- The confirmation flag does not make the legacy generic tax calculation product-wise or compliant. It must not be enabled until all required facts are supplied and the order/tax implementation has been reviewed.
- Product and order schemas still do not provide a complete verified per-line HSN/rate/inclusive-exclusive tax snapshot. Existing inferred HSN and tax values must be treated as unverified.
- Invoice records created during order creation are drafts. No issued timestamp is assigned to new drafts. Their server-generated PDFs omit unconfirmed tax/HSN/GST particulars and state that they are not tax invoices.
- Statutory invoice PDF output is blocked in the current renderer. No invoice issuance endpoint was added or used.

## Required work after confirmation

1. Add accountant-approved per-product HSN, rate and price-basis fields with Admin validation and effective dates.
2. Calculate each line from trusted server-side product data using decimal-safe arithmetic; snapshot classification, taxable value, discount, tax components and rounding on the order.
3. Implement confirmed seller/ship-to place-of-supply rules and validate shipping/fee/discount tax treatment.
4. Build immutable statutory invoice snapshots and reports from those snapshots, not current product settings.
5. Implement issuance at the accountant-approved business event, allocate the sequential invoice number at that event, and keep corrections in credit/debit notes.
6. Have the accountant review sample invoices, refunds/credit notes, and GST report reconciliation before setting production confirmation flags.

## Safe operations now

- Do not set either confirmation flag merely to unblock checkout or PDF generation.
- Do not rely on current `gstRate`, seller state, HSN values or tax labels as approved data.
- Do not retroactively recalculate existing customer orders without a reviewed migration plan and backup.
- Keep all generated customer-facing PDFs clearly identified as draft order billing copies.
