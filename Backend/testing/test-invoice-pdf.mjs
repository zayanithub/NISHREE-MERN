import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import Invoice from "../models/Invoice.js";
import Order from "../models/Order.js";
import {
  getAdminInvoicePdf,
  getCustomerInvoicePdf,
} from "../service/invoicePdfService.js";
import { renderInvoicePdf } from "../utils/invoicePdf.js";

const USER_ID = "507f1f77bcf86cd799439011";
const OTHER_USER_ID = "507f1f77bcf86cd799439014";
const ORDER_ID = "507f1f77bcf86cd799439012";
const INVOICE_ID = "507f1f77bcf86cd799439013";
const testDirectory = path.dirname(fileURLToPath(import.meta.url));

const invoice = () => ({
  _id: INVOICE_ID,
  invoiceNumber: "INV-2026-0001",
  order: ORDER_ID,
  user: USER_ID,
  status: "draft",
  paymentStatus: "pending",
  customerName: "Sample Customer",
  customerPhone: "9000000000",
  sellerDetails: { storeName: "Nishree Attire", address: "Chennai" },
  billingAddress: { addressLine1: "1 Market Road", city: "Chennai" },
  items: [{
    productName: "Saree",
    quantity: 1,
    unitPrice: 1250,
    lineTotal: 1250,
    hsnCode: "must-not-be-asserted",
  }],
  subtotal: 1250,
  taxAmount: 59.52,
  cgstAmount: 29.76,
  sgstAmount: 29.76,
  shippingAmount: 75,
  codFee: 0,
  platformFee: 0,
  totalAmount: 1325,
  save: async function () {},
});

test("server PDF is a valid PDF draft and does not print unverified HSN or GST figures", () => {
  const buffer = renderInvoicePdf(invoice(), { orderNumber: "NIA-2026-0001" });
  const text = buffer.toString("ascii");
  assert.ok(text.startsWith("%PDF-1.4"));
  assert.ok(text.includes("ORDER RECEIPT - DRAFT"));
  assert.ok(text.includes("Tax particulars, HSN, rates, seller GSTIN, and invoice issue timing are not confirmed."));
  assert.equal(text.includes("must-not-be-asserted"), false);
  assert.equal(text.includes("59.52"), false);
  assert.equal(text.includes("GST included"), false);
  assert.ok(text.includes("xref"));
  assert.ok(text.includes("%%EOF"));
});

test("customer invoice lookup scopes the order and invoice to the authenticated owner", async (t) => {
  let invoiceLookup;
  t.mock.method(Order, "findOne", async (filter) => {
    assert.deepEqual(filter, { _id: ORDER_ID, user: USER_ID });
    return { _id: ORDER_ID, user: USER_ID, orderNumber: "NIA-2026-0001" };
  });
  t.mock.method(Invoice, "findOne", async (filter) => {
    invoiceLookup = filter;
    return null;
  });

  await assert.rejects(
    getCustomerInvoicePdf({ orderId: ORDER_ID, userId: USER_ID }),
    { statusCode: 404 }
  );
  assert.equal(invoiceLookup.order, ORDER_ID);
  assert.equal(invoiceLookup.user, USER_ID);
});

test("customer cannot use another customer's order ID and missing admin invoice returns 404", async (t) => {
  t.mock.method(Order, "findOne", async () => null);
  await assert.rejects(
    getCustomerInvoicePdf({ orderId: ORDER_ID, userId: OTHER_USER_ID }),
    { statusCode: 404 }
  );

  t.mock.method(Invoice, "findById", async () => null);
  await assert.rejects(getAdminInvoicePdf(INVOICE_ID), { statusCode: 404 });
});

test("admin PDF access validates the stored order relationship", async (t) => {
  const savedInvoice = invoice();
  t.mock.method(Invoice, "findById", async () => savedInvoice);
  t.mock.method(Order, "findById", async () => ({
    _id: ORDER_ID,
    user: OTHER_USER_ID,
    orderNumber: "NIA-OTHER",
  }));
  await assert.rejects(getAdminInvoicePdf(INVOICE_ID), { statusCode: 404 });
});

test("issued PDF output is blocked while item-level tax and issue rules are unconfirmed", async (t) => {
  const savedInvoice = invoice();
  savedInvoice.status = "issued";
  t.mock.method(Invoice, "findById", async () => savedInvoice);
  t.mock.method(Order, "findById", async () => ({
    _id: ORDER_ID,
    user: USER_ID,
    orderNumber: "NIA-2026-0001",
  }));
  await assert.rejects(
    getAdminInvoicePdf(INVOICE_ID),
    { statusCode: 409 }
  );
});

test("authorized customer receives a private PDF and metadata is saved", async (t) => {
  const storageDir = await mkdtemp(
    path.join(testDirectory, ".tmp-private-invoice-")
  );
  const originalStorageDir = process.env.INVOICE_STORAGE_DIR;
  process.env.INVOICE_STORAGE_DIR = storageDir;
  t.after(async () => {
    if (originalStorageDir === undefined) delete process.env.INVOICE_STORAGE_DIR;
    else process.env.INVOICE_STORAGE_DIR = originalStorageDir;
    await rm(storageDir, { recursive: true, force: true });
  });

  const savedInvoice = invoice();
  let saved = false;
  savedInvoice.save = async function () { saved = true; };
  t.mock.method(Order, "findOne", async () => ({
    _id: ORDER_ID,
    user: USER_ID,
    orderNumber: "NIA-2026-0001",
  }));
  t.mock.method(Invoice, "findOne", async () => savedInvoice);

  const result = await getCustomerInvoicePdf({
    orderId: ORDER_ID,
    userId: USER_ID,
  });
  assert.ok(result.buffer.toString("ascii").startsWith("%PDF-1.4"));
  assert.equal(result.filename, "INV-2026-0001.pdf");
  assert.equal(saved, true);
  assert.equal(savedInvoice.pdf.sha256.length, 64);
  const stored = await readFile(path.join(storageDir, `${INVOICE_ID}-maroon-peach-v2.pdf`));
  assert.deepEqual(stored, result.buffer);

  t.mock.method(Invoice, "findById", async () => savedInvoice);
  t.mock.method(Order, "findById", async () => ({
    _id: ORDER_ID,
    user: USER_ID,
    orderNumber: "NIA-2026-0001",
  }));
  const adminResult = await getAdminInvoicePdf(INVOICE_ID);
  assert.deepEqual(adminResult.buffer, result.buffer);
});
