import { createHash, randomUUID } from "node:crypto";
import { mkdir, open, readFile, rename, lstat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import CustomOrder from "../models/CustomOrder.js";
import Invoice from "../models/Invoice.js";
import Order from "../models/Order.js";
import { renderInvoicePdf } from "../utils/invoicePdf.js";

const backendRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);
const defaultStorageDirectory = path.join(backendRoot, "private", "invoices");

const createError = (message, statusCode) =>
  Object.assign(new Error(message), { statusCode });

const isValidObjectId = (value) =>
  typeof value === "string" && /^[a-f\d]{24}$/i.test(value);

const storageDirectory = () => {
  const directory = path.resolve(
    process.env.INVOICE_STORAGE_DIR || defaultStorageDirectory
  );
  const publicDirectory = path.resolve(backendRoot, "..", "Frontend", "public");
  const relative = path.relative(publicDirectory, directory);
  const insidePublic =
    relative === "" ||
    (relative !== ".." &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative));

  if (insidePublic) {
    throw createError(
      "Invoice storage must not be located in the public frontend directory.",
      500
    );
  }
  return directory;
};

const persistPdf = async (invoice, orderNumber) => {
  if (!invoice?._id || !/^[a-f\d]{24}$/i.test(String(invoice._id))) {
    throw createError("Invoice record is invalid.", 500);
  }

  const directory = storageDirectory();
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const directoryInfo = await lstat(directory);
  if (directoryInfo.isSymbolicLink() || !directoryInfo.isDirectory()) {
    throw createError("Invoice storage directory is not a private directory.", 500);
  }

  const storageKey = `${invoice._id}-maroon-peach-v2.pdf`;
  const filePath = path.join(directory, storageKey);
  if (invoice.pdf?.storageKey === storageKey && invoice.pdf?.sha256) {
    try {
      const existing = await readFile(filePath);
      const digest = createHash("sha256").update(existing).digest("hex");
      if (digest !== invoice.pdf.sha256) {
        throw createError("Stored invoice PDF failed its integrity check.", 500);
      }
      return { buffer: existing, storageKey };
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }

  const buffer = renderInvoicePdf(invoice, { orderNumber });
  const sha256 = createHash("sha256").update(buffer).digest("hex");
  const temporaryPath = path.join(directory, `${invoice._id}.${randomUUID()}.tmp`);
  const fileHandle = await open(temporaryPath, "wx", 0o600);
  try {
    await fileHandle.writeFile(buffer);
    await fileHandle.sync();
  } finally {
    await fileHandle.close();
  }
  await rename(temporaryPath, filePath);

  invoice.pdf = {
    storageKey,
    sha256,
    fileSize: buffer.length,
    generatedAt: new Date(),
  };
  await invoice.save();
  return { buffer, storageKey };
};

const createDownload = async (invoice, orderNumber) => {
  if (invoice.status !== "draft") {
    throw createError(
      "Statutory invoice downloads are disabled until product-wise tax particulars and invoice issuance timing are confirmed.",
      409
    );
  }
  const { buffer } = await persistPdf(invoice, orderNumber);
  const safeNumber = String(invoice.invoiceNumber || invoice._id)
    .replace(/[^\w.-]/g, "_")
    .slice(0, 80);
  return {
    buffer,
    filename: `${safeNumber}.pdf`,
  };
};

export const getCustomerInvoicePdf = async ({ orderId, userId }) => {
  if (!isValidObjectId(orderId) || !isValidObjectId(userId)) {
    throw createError("Invoice not found.", 404);
  }

  const order = await Order.findOne({
    _id: orderId,
    user: userId,
  });
  if (!order) throw createError("Invoice not found.", 404);

  const invoice = await Invoice.findOne({
    order: order._id,
    user: userId,
  });
  if (
    !invoice ||
    String(invoice.order) !== String(order._id) ||
    (order.invoiceNumber &&
      String(order.invoiceNumber) !== String(invoice.invoiceNumber))
  ) {
    throw createError("Invoice not found.", 404);
  }
  if (String(order.user) !== String(invoice.user)) {
    throw createError("Invoice not found.", 404);
  }

  return createDownload(invoice, order.orderNumber);
};

export const getAdminInvoicePdf = async (invoiceId) => {
  if (!isValidObjectId(invoiceId)) {
    throw createError("Invoice not found.", 404);
  }

  const invoice = await Invoice.findById(invoiceId);
  if (!invoice) throw createError("Invoice not found.", 404);

  let orderNumber = "";
  let hasValidOwner = false;
  if (invoice.order) {
    const order = await Order.findById(invoice.order);
    if (
      order &&
      String(order.user) === String(invoice.user) &&
      (!order.invoiceNumber ||
        String(order.invoiceNumber) === String(invoice.invoiceNumber))
    ) {
      orderNumber = order.orderNumber;
      hasValidOwner = true;
    }
  }
  if (invoice.customOrder) {
    const customOrder = await CustomOrder.findById(invoice.customOrder);
    if (customOrder) {
      orderNumber = customOrder.orderNumber;
      hasValidOwner = true;
    }
  }
  if (!hasValidOwner) throw createError("Invoice not found.", 404);

  return createDownload(invoice, orderNumber);
};
