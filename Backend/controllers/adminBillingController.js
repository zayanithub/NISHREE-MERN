import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import CreditNote from "../models/CreditNote.js";
import CustomOrder from "../models/CustomOrder.js";
import Invoice from "../models/Invoice.js";
import ShippingLabel from "../models/ShippingLabel.js";
import TaxSettings from "../models/TaxSettings.js";
import {
  assertTaxSettingsConfirmedForProduction,
  calculateIndiaOrderTotals,
} from "../utils/indiaTax.js";
import generateInvoiceNumber from "../utils/invoiceNumber.js";

const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const getSettings = async () => (await TaxSettings.findOne({ key: "store" }).lean()) || new TaxSettings().toObject();
const numeric = (value, label, { min = 0, max = Number.MAX_SAFE_INTEGER, integer = false } = {}) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max || (integer && !Number.isInteger(parsed))) {
    throw fail(`${label} is invalid.`);
  }
  return parsed;
};

export const getTaxSettingsController = async (_req, res, next) => {
  try {
    return res.status(200).json({ success: true, settings: await getSettings() });
  } catch (error) {
    return next(error);
  }
};

export const updateTaxSettingsController = async (req, res, next) => {
  try {
    const body = req.body || {};
    const allowed = new Set([
      "storeName", "address", "state", "gstin", "hsnCodes", "delivery",
      "codFee", "platformFeeRate", "invoicePrefix",
      "taxConfigurationConfirmed", "invoiceIssuanceConfirmed",
    ]);
    const unknown = Object.keys(body).filter((key) => !allowed.has(key));
    if (unknown.length) throw fail(`Unsupported tax setting(s): ${unknown.join(", ")}.`);
    if (body.hsnCodes && (typeof body.hsnCodes !== "object" || Array.isArray(body.hsnCodes))) throw fail("HSN settings must be an object.");
    if (body.delivery && (typeof body.delivery !== "object" || Array.isArray(body.delivery))) throw fail("Delivery settings must be an object.");
    if (body.hsnCodes && Object.keys(body.hsnCodes).some((key) => !["cotton", "silk", "synthetic"].includes(key))) throw fail("An unsupported HSN category was provided.");
    const current = await getSettings();
    for (const field of ["taxConfigurationConfirmed", "invoiceIssuanceConfirmed"]) {
      if (body[field] !== undefined && typeof body[field] !== "boolean") {
        throw fail(`${field} must be true or false.`);
      }
    }
    const taxInputsChanged = [
      "storeName", "address", "state", "gstin", "hsnCodes", "delivery",
      "codFee", "platformFeeRate",
    ].some((field) => body[field] !== undefined);
    const updatedValues = {
      storeName: String(body.storeName ?? current.storeName).trim(),
      address: String(body.address ?? current.address).trim(),
      state: String(body.state ?? current.state).trim(),
      gstin: String(body.gstin ?? current.gstin).trim().toUpperCase(),
      hsnCodes: { ...current.hsnCodes, ...(body.hsnCodes || {}) },
      delivery: { ...current.delivery, ...(body.delivery || {}) },
      codFee: numeric(body.codFee ?? current.codFee, "COD fee"),
      platformFeeRate: numeric(body.platformFeeRate ?? current.platformFeeRate, "Platform fee rate"),
      invoicePrefix: String(body.invoicePrefix ?? current.invoicePrefix).trim().toUpperCase(),
      taxConfigurationConfirmed:
        body.taxConfigurationConfirmed ??
        (taxInputsChanged ? false : current.taxConfigurationConfirmed ?? false),
      invoiceIssuanceConfirmed:
        body.invoiceIssuanceConfirmed ??
        (taxInputsChanged ? false : current.invoiceIssuanceConfirmed ?? false),
    };
    if (
      updatedValues.invoiceIssuanceConfirmed &&
      !updatedValues.taxConfigurationConfirmed
    ) {
      throw fail("Invoice issuance cannot be confirmed until the tax configuration is confirmed.");
    }
    if (!updatedValues.storeName || !updatedValues.address || !updatedValues.state) throw fail("Store name, address, and state are required.");
    if (updatedValues.invoicePrefix.length > 12 || !/^[A-Z0-9-]+$/.test(updatedValues.invoicePrefix)) throw fail("Invoice prefix must use up to 12 letters, numbers, or hyphens.");
    if (updatedValues.gstin && !/^[0-9A-Z]{15}$/.test(updatedValues.gstin)) throw fail("GSTIN must contain 15 uppercase letters or numbers.");
    for (const [key, code] of Object.entries(updatedValues.hsnCodes)) {
      if (typeof code !== "string" || !code.trim() || code.trim().length > 40) throw fail(`HSN code for ${key} is invalid.`);
    }
    const deliveryKeys = new Set(["localMin", "localMax", "interstateMin", "interstateMax"]);
    if (Object.keys(updatedValues.delivery).some((key) => !deliveryKeys.has(key))) throw fail("An unsupported delivery setting was provided.");
    for (const [key, value] of Object.entries(updatedValues.delivery)) updatedValues.delivery[key] = numeric(value, key, { max: 10000 });
    if (updatedValues.delivery.localMin > updatedValues.delivery.localMax || updatedValues.delivery.interstateMin > updatedValues.delivery.interstateMax) {
      throw fail("Delivery minimums must not exceed their maximums.");
    }
    if (updatedValues.delivery.localMin < 70 || updatedValues.delivery.localMax > 80 || updatedValues.delivery.interstateMin < 80 || updatedValues.delivery.interstateMax > 100) {
      throw fail("Tamil Nadu delivery must remain within ₹70–₹80 and other-state delivery within ₹80–₹100.");
    }
    if (updatedValues.codFee < 59 || updatedValues.codFee > 70) throw fail("COD fee must remain between ₹59 and ₹70.");
    const settings = await TaxSettings.findOneAndUpdate(
      { key: "store" },
      { $set: updatedValues, $setOnInsert: { key: "store", gstRate: 5 } },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
    );
    return res.status(200).json({ success: true, settings });
  } catch (error) {
    return next(error);
  }
};

export const createCustomOrderController = async (req, res, next) => {
  let createdOrder;
  let createdInvoice;
  try {
    const body = req.body || {};
    const allowedBodyFields = new Set(["customer", "items", "paymentMethod", "source"]);
    if (Object.keys(body).some((key) => !allowedBodyFields.has(key))) throw fail("Custom order contains unsupported fields.");
    const customer = body.customer || {};
    const items = body.items;
    if (!Array.isArray(items) || items.length !== 1) throw fail("Provide one saree line item.");
    const allowedCustomerFields = new Set(["fullName", "phone", "addressLine1", "addressLine2", "city", "state", "postalCode"]);
    if (!customer || typeof customer !== "object" || Array.isArray(customer) || Object.keys(customer).some((key) => !allowedCustomerFields.has(key))) {
      throw fail("Customer details contain unsupported fields.");
    }
    const item = items[0];
    const allowedItemFields = new Set(["productName", "hsnCode", "quantity", "unitPrice"]);
    if (!item || typeof item !== "object" || Array.isArray(item) || Object.keys(item).some((key) => !allowedItemFields.has(key))) {
      throw fail("Product details contain unsupported fields.");
    }
    const requiredCustomerFields = ["fullName", "phone", "addressLine1", "city", "state", "postalCode"];
    for (const field of requiredCustomerFields) {
      if (typeof customer[field] !== "string" || !customer[field].trim()) throw fail(`Customer ${field} is required.`);
    }
    if (customer.fullName.length > 100 || customer.phone.length > 20 || customer.addressLine1.length > 200 || customer.city.length > 100 || customer.state.length > 80 || String(customer.addressLine2 || "").length > 200) {
      throw fail("Customer details exceed the allowed length.");
    }
    if (!/^\d{6}$/.test(customer.postalCode.trim())) throw fail("Enter a valid six-digit pincode.");
    if (!["phonepe", "cod"].includes(body.paymentMethod)) throw fail("Payment method must be prepaid or COD.");
    const quantity = numeric(item.quantity, "Quantity", { min: 1, max: 20, integer: true });
    const rate = numeric(item.unitPrice, "Base rate", { min: 0.01, max: 10000000 });
    const productName = String(item.productName || "").trim();
    const hsnCode = String(item.hsnCode || "").trim();
    const allowedSources = ["whatsapp", "instagram", "phone", "other"];
    if (body.source !== undefined && !allowedSources.includes(body.source)) throw fail("Order source is invalid.");
    const source = body.source || "other";
    if (!productName || productName.length > 150 || !hsnCode) throw fail("Product name and HSN code are required and must be valid.");

    const settings = await getSettings();
    assertTaxSettingsConfirmedForProduction(settings);
    const supportedHsnCodes = Object.values(settings.hsnCodes || {}).map((code) => String(code).trim());
    if (!supportedHsnCodes.includes(hsnCode)) throw fail("Choose an HSN code from the configured saree categories.");
    const taxableValue = Math.round((rate * quantity + Number.EPSILON) * 100) / 100;
    const pricing = calculateIndiaOrderTotals({ taxableValue, state: customer.state, paymentMethod: body.paymentMethod, settings });
    const createdAt = new Date();
    const customerSnapshot = {
      fullName: customer.fullName.trim(),
      phone: customer.phone.trim(),
      addressLine1: customer.addressLine1.trim(),
      addressLine2: String(customer.addressLine2 || "").trim(),
      city: customer.city.trim(),
      state: customer.state.trim(),
      postalCode: customer.postalCode.trim(),
      country: "India",
    };

    createdOrder = await CustomOrder.create({
      orderNumber: `CUSTOM-${randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase()}`,
      customer: customerSnapshot,
      items: [{ productName, hsnCode, quantity, unitPrice: rate, lineTotal: taxableValue }],
      taxableValue,
      taxAmount: pricing.taxAmount,
      cgstAmount: pricing.cgstAmount,
      sgstAmount: pricing.sgstAmount,
      igstAmount: pricing.igstAmount,
      shippingAmount: pricing.shippingAmount,
      codFee: pricing.codFee,
      platformFee: pricing.platformFee,
      totalAmount: pricing.totalAmount,
      paymentMethod: body.paymentMethod,
      source,
    });

    const invoiceNumber = await generateInvoiceNumber(settings.invoicePrefix, createdAt);
    createdInvoice = await Invoice.create({
      invoiceNumber,
      customOrder: createdOrder._id,
      customerName: customerSnapshot.fullName,
      customerPhone: customerSnapshot.phone,
      sellerDetails: {
        storeName: settings.storeName,
        address: settings.address,
        state: settings.state,
        gstin: settings.gstin,
      },
      billingAddress: customerSnapshot,
      shippingAddress: customerSnapshot,
      items: [{ productName, sku: "", hsnCode, quantity, unitPrice: rate, lineTotal: taxableValue, taxAmount: pricing.taxAmount }],
      subtotal: taxableValue,
      taxAmount: pricing.taxAmount,
      cgstAmount: pricing.cgstAmount,
      sgstAmount: pricing.sgstAmount,
      igstAmount: pricing.igstAmount,
      shippingAmount: pricing.shippingAmount,
      codFee: pricing.codFee,
      platformFee: pricing.platformFee,
      totalAmount: pricing.totalAmount,
      paymentMethod: body.paymentMethod,
      paymentStatus: "pending",
    });
    const label = await ShippingLabel.create({
      customOrder: createdOrder._id,
      invoice: createdInvoice._id,
      layout: "thermal-4x6",
    });
    return res.status(201).json({ success: true, order: createdOrder, invoice: createdInvoice, label });
  } catch (error) {
    if (createdInvoice) await Invoice.deleteOne({ _id: createdInvoice._id });
    if (createdOrder) await CustomOrder.deleteOne({ _id: createdOrder._id });
    return next(error);
  }
};

export const listBillingInvoicesController = async (req, res, next) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    const filter = {};
    if (req.query.from || req.query.to) {
      filter.issuedAt = {};
      if (req.query.from) filter.issuedAt.$gte = new Date(req.query.from);
      if (req.query.to) filter.issuedAt.$lte = new Date(`${req.query.to}T23:59:59.999Z`);
    }
    if (req.query.search) {
      const search = String(req.query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [{ invoiceNumber: new RegExp(search, "i") }, { customerName: new RegExp(search, "i") }, { customerPhone: new RegExp(search, "i") }];
    }
    const [invoices, total] = await Promise.all([
      Invoice.find(filter)
        .populate("order", "paymentStatus")
        .populate("customOrder", "paymentStatus")
        .sort({ issuedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Invoice.countDocuments(filter),
    ]);
    const records = invoices.map((invoice) => ({
      ...invoice,
      paymentStatus: invoice.order?.paymentStatus || invoice.customOrder?.paymentStatus || invoice.paymentStatus,
    }));
    return res.status(200).json({ success: true, invoices: records, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) {
    return next(error);
  }
};

export const listCustomOrdersController = async (req, res, next) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    const [orders, total] = await Promise.all([
      CustomOrder.find().sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      CustomOrder.countDocuments(),
    ]);
    return res.status(200).json({ success: true, orders, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) {
    return next(error);
  }
};

export const listCreditNotesController = async (_req, res, next) => {
  try {
    const creditNotes = await CreditNote.find().sort({ createdAt: -1 }).limit(200).populate("invoice", "invoiceNumber customerName").lean();
    return res.status(200).json({ success: true, creditNotes });
  } catch (error) {
    return next(error);
  }
};

export const createCreditNoteController = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.invoiceId)) throw fail("Invalid invoice ID.");
    const invoice = await Invoice.findById(req.params.invoiceId).lean();
    if (!invoice) throw fail("Invoice not found.", 404);
    if (invoice.paymentStatus === "refunded") throw fail("This invoice is already fully refunded.", 409);
    const creditNoteNumber = `CN-${new Date().getFullYear()}-${randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase()}`;
    const creditNote = await CreditNote.create({
      creditNoteNumber,
      invoice: invoice._id,
      order: invoice.order,
      customOrder: invoice.customOrder,
      reason: String(req.body?.reason || "Return / cancellation adjustment").trim(),
      taxableValue: Math.max(0, invoice.subtotal - invoice.discountAmount),
      cgstAmount: invoice.cgstAmount,
      sgstAmount: invoice.sgstAmount,
      igstAmount: invoice.igstAmount,
      totalAmount: invoice.totalAmount,
    });
    return res.status(201).json({ success: true, creditNote });
  } catch (error) {
    return next(error);
  }
};
