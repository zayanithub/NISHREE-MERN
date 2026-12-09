import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync, inflateSync } from "node:zlib";

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MAROON = "0.329 0.063 0.153";
const BURGUNDY = "0.239 0.043 0.110";
const GOLD = "0.722 0.584 0.353";
const PEACH = "0.973 0.851 0.804";
const IVORY = "0.996 0.988 0.973";
const INK = "0.180 0.125 0.145";
const MUTED = "0.420 0.335 0.365";
const workspaceRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

const formatAmount = (value) => {
  const amount = Number(value);
  return Number.isFinite(amount) ? `INR ${amount.toFixed(2)}` : "INR 0.00";
};
const pdfSafeText = (value) =>
  String(value ?? "")
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/[()\\]/g, "\\$&");
const textWidth = (value, size) => String(value ?? "").length * size * 0.51;
const centeredX = (value, size) => (PAGE_WIDTH - textWidth(value, size)) / 2;
const wrappedLines = (value, width = 66) => {
  const words = String(value ?? "").normalize("NFKD").replace(/[^\x20-\x7E]/g, "").split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    if (line && `${line} ${word}`.length > width) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
};
const imageChunks = (buffer) => {
  const chunks = [];
  for (let offset = 8; offset < buffer.length;) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("ascii", offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") chunks.ihdr = data;
    if (type === "IDAT") chunks.push(data);
    if (type === "IEND") break;
    offset += 12 + length;
  }
  return chunks;
};
const paeth = (left, up, upperLeft) => {
  const estimate = left + up - upperLeft;
  const leftDistance = Math.abs(estimate - left);
  const upDistance = Math.abs(estimate - up);
  const upperLeftDistance = Math.abs(estimate - upperLeft);
  if (leftDistance <= upDistance && leftDistance <= upperLeftDistance) return left;
  return upDistance <= upperLeftDistance ? up : upperLeft;
};
const loadLogoImages = () => {
  try {
    const logoPath = path.join(workspaceRoot, "Frontend", "src", "assets", "Nishree Attire Navbar Logo.png");
    const chunks = imageChunks(readFileSync(logoPath));
    if (!chunks.ihdr || chunks.length === 0) return null;
    const width = chunks.ihdr.readUInt32BE(0);
    const height = chunks.ihdr.readUInt32BE(4);
    const bitDepth = chunks.ihdr[8];
    const colorType = chunks.ihdr[9];
    if (bitDepth !== 8 || colorType !== 6) return null;
    const bytesPerPixel = 4;
    const rowBytes = width * bytesPerPixel;
    const filtered = inflateSync(Buffer.concat(chunks));
    const pixels = Buffer.alloc(height * rowBytes);
    for (let y = 0; y < height; y += 1) {
      const filter = filtered[y * (rowBytes + 1)];
      const sourceStart = y * (rowBytes + 1) + 1;
      const targetStart = y * rowBytes;
      for (let x = 0; x < rowBytes; x += 1) {
        const raw = filtered[sourceStart + x];
        const left = x >= bytesPerPixel ? pixels[targetStart + x - bytesPerPixel] : 0;
        const up = y > 0 ? pixels[targetStart + x - rowBytes] : 0;
        const upperLeft = y > 0 && x >= bytesPerPixel ? pixels[targetStart + x - rowBytes - bytesPerPixel] : 0;
        const predictor = filter === 1
          ? left
          : filter === 2
            ? up
            : filter === 3
              ? Math.floor((left + up) / 2)
              : filter === 4
                ? paeth(left, up, upperLeft)
                : 0;
        pixels[targetStart + x] = (raw + predictor) & 255;
      }
    }
    const targetWidth = Math.min(360, width);
    const targetHeight = Math.max(1, Math.round(height * targetWidth / width));
    const rgbRows = [];
    const alphaRows = [];
    for (let targetY = 0; targetY < targetHeight; targetY += 1) {
      const sourceY = Math.min(height - 1, Math.floor(targetY * height / targetHeight));
      const rgbRow = Buffer.alloc(1 + targetWidth * 3);
      const alphaRow = Buffer.alloc(1 + targetWidth);
      for (let targetX = 0; targetX < targetWidth; targetX += 1) {
        const sourceX = Math.min(width - 1, Math.floor(targetX * width / targetWidth));
        const sourceIndex = sourceY * rowBytes + sourceX * bytesPerPixel;
        const targetIndex = 1 + targetX * 3;
        rgbRow[targetIndex] = pixels[sourceIndex];
        rgbRow[targetIndex + 1] = pixels[sourceIndex + 1];
        rgbRow[targetIndex + 2] = pixels[sourceIndex + 2];
        alphaRow[1 + targetX] = pixels[sourceIndex + 3];
      }
      rgbRows.push(rgbRow);
      alphaRows.push(alphaRow);
    }
    return {
      width: targetWidth,
      height: targetHeight,
      rgb: deflateSync(Buffer.concat(rgbRows)),
      alpha: deflateSync(Buffer.concat(alphaRows)),
    };
  } catch {
    return null;
  }
};
const addText = (commands, value, x, y, size = 9, color = INK, bold = false) => {
  commands.push(`BT /${bold ? "F2" : "F1"} ${size} Tf ${color} rg 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${pdfSafeText(value)}) Tj ET`);
};
const addRect = (commands, x, y, width, height, color) => {
  commands.push(`q ${color} rg ${x} ${y} ${width} ${height} re f Q`);
};
const addLine = (commands, x1, y1, x2, y2, color = MAROON, lineWidth = 0.7) => {
  commands.push(`q ${color} RG ${lineWidth} w ${x1} ${y1} m ${x2} ${y2} l S Q`);
};
const addParagraph = (commands, value, x, y, { size = 8, color = INK, width = 42, lineGap = size + 3 } = {}) => {
  const lines = wrappedLines(value, width);
  lines.forEach((line, index) => addText(commands, line, x, y - index * lineGap, size, color));
  return lines.length * lineGap;
};

const createBrandPage = (storeName, address, gstin, title, logo) => {
  const commands = [];
  addRect(commands, 0, 692, PAGE_WIDTH, 150, MAROON);
  if (logo) {
    const imageHeight = 53;
    const imageWidth = imageHeight * logo.width / logo.height;
    commands.push(`q ${imageWidth.toFixed(2)} 0 0 ${imageHeight} ${((PAGE_WIDTH - imageWidth) / 2).toFixed(2)} 778 cm /Logo Do Q`);
  }
  addText(commands, storeName, centeredX(storeName, 15), 757, 15, IVORY, true);
  addText(commands, title, centeredX(title, 9), 738, 9, GOLD, true);
  if (address) addText(commands, address, centeredX(address, 7), 721, 7, IVORY);
  if (gstin) {
    const gstinLine = `GSTIN: ${gstin}`;
    addText(commands, gstinLine, centeredX(gstinLine, 7), 708, 7, IVORY);
  }
  addLine(commands, 42, 692, 553, 692, GOLD, 1.5);
  return commands;
};
const createItemHeader = (commands, y) => {
  addText(commands, "ITEMS", 48, y, 10, MAROON, true);
  y -= 19;
  addRect(commands, 46, y - 7, 503, 21, PEACH);
  addText(commands, "PRODUCT", 52, y, 8, MAROON, true);
  addText(commands, "QTY", 340, y, 8, MAROON, true);
  addText(commands, "UNIT PRICE", 386, y, 8, MAROON, true);
  addText(commands, "AMOUNT", 483, y, 8, MAROON, true);
  return y - 21;
};

const buildInvoicePages = (invoice, orderNumber, logo) => {
  const storeName = invoice.sellerDetails?.storeName || "Nishree Attire";
  const sellerAddress = invoice.sellerDetails?.address || "";
  const gstin = invoice.sellerDetails?.gstin || "";
  const draft = invoice.status !== "issued";
  const title = draft ? "ORDER RECEIPT - DRAFT" : "INVOICE";
  const documentDate = new Date(draft ? invoice.createdAt || Date.now() : invoice.issuedAt || Date.now())
    .toLocaleDateString("en-IN");
  const productAmount = Math.max(0, Number(invoice.subtotal || 0));
  const discount = Math.max(0, Number(invoice.discountAmount || 0));
  const shipping = Math.max(0, Number(invoice.shippingAmount || 0));
  const recordedTotal = Number(invoice.totalAmount || 0);
  const currentPricing = Math.abs(recordedTotal - (Math.max(0, productAmount - discount) + shipping)) < 0.02;
  const pages = [];
  const startPage = (continued = false) => {
    const page = createBrandPage(storeName, sellerAddress, gstin, continued ? "ORDER RECEIPT · CONTINUED" : title, logo);
    pages.push(page);
    return page;
  };
  let commands = startPage();
  let y = 680;
  const invoiceRef = invoice.invoiceNumber || "Pending";
  const dateLabel = `Date: ${documentDate}`;
  addText(commands, `${draft ? "Draft reference" : "Invoice number"}: ${invoiceRef}`, 48, y, 9, MAROON, true);
  addText(commands, dateLabel, 390, y, 9, MUTED);
  y -= 18;

  const billing = invoice.billingAddress || {};
  const billingLines = [
    invoice.customerName,
    billing.addressLine1,
    billing.addressLine2,
    [billing.city, billing.state, billing.postalCode].filter(Boolean).join(", "),
  ].filter(Boolean);
  const shippingAddress = invoice.shippingAddress || {};
  const shippingLines = [
    shippingAddress.fullName,
    shippingAddress.addressLine1,
    shippingAddress.addressLine2,
    [shippingAddress.city, shippingAddress.state, shippingAddress.postalCode].filter(Boolean).join(", "),
    shippingAddress.phone,
  ].filter(Boolean);
  const partyY = y - 57;
  addRect(commands, 46, partyY, 244, 50, "0.996 0.970 0.957");
  addRect(commands, 305, partyY, 244, 50, "0.996 0.970 0.957");
  addText(commands, "BILL TO", 54, y - 13, 8, MAROON, true);
  addText(commands, "SHIP TO", 313, y - 13, 8, MAROON, true);
  addParagraph(commands, billingLines.join(", ") || "Customer", 54, y - 27, { size: 7, width: 37, lineGap: 9 });
  addParagraph(commands, shippingLines.join(", ") || (orderNumber ? `Order: ${orderNumber}` : "Delivery address not recorded"), 313, y - 27, { size: 7, width: 37, lineGap: 9 });
  y = partyY - 22;
  y = createItemHeader(commands, y);

  for (const item of invoice.items || []) {
    const titleLines = wrappedLines(item.productName || "Item", 42);
    const rowHeight = Math.max(27, titleLines.length * 11 + 12);
    if (y - rowHeight < 55) {
      commands = startPage(true);
      y = createItemHeader(commands, 680);
    }
    titleLines.forEach((line, index) => addText(commands, line, 52, y - 10 - index * 11, 8, INK));
    addText(commands, String(item.quantity || 0), 343, y - 10, 8, INK);
    const unitPrice = formatAmount(item.unitPrice);
    addText(commands, unitPrice, 382, y - 10, 8, INK);
    const lineTotal = formatAmount(item.lineTotal);
    addText(commands, lineTotal, 477, y - 10, 8, MAROON, true);
    y -= rowHeight;
    addLine(commands, 46, y, 549, y, "0.780 0.549 0.596", 0.35);
  }

  if (y - 155 < 55) {
    commands = startPage(true);
    y = 680;
  }
  y -= 14;
  const totalRow = (label, value, bold = false) => {
    const size = bold ? 10 : 9;
    const amountText = formatAmount(value);
    addText(commands, label, 315, y, size, bold ? MAROON : INK, bold);
    addText(commands, amountText, 545 - textWidth(amountText, size), y, size, MAROON, bold);
    y -= bold ? 18 : 15;
  };
  totalRow("Products", productAmount);
  if (discount > 0) totalRow("Discount", -discount);
  totalRow("Delivery charge", shipping);
  totalRow(currentPricing ? "FINAL PAYABLE AMOUNT" : "AMOUNT PAID / RECORDED", recordedTotal, true);
  y -= 6;
  addLine(commands, 315, y, 549, y, MAROON, 1.5);
  y -= 18;
  addText(commands, `Payment status: ${invoice.paymentStatus || "pending"}`, 48, y, 8, MUTED);
  y -= 13;
  if (draft) {
    addParagraph(commands, "Tax particulars, HSN, rates, seller GSTIN, and invoice issue timing are not confirmed.", 48, y, { size: 7, color: MUTED, width: 100 });
    y -= 12;
    addParagraph(commands, "This document is a draft order billing copy, not a statutory tax invoice.", 48, y, { size: 7, color: MUTED, width: 80 });
  }

  pages.forEach((page, index) => {
    page.push(`q ${BURGUNDY} rg 0 0 ${PAGE_WIDTH} 34 re f Q`);
    const footer = `${storeName}  ·  Page ${index + 1} of ${pages.length}`;
    addText(page, footer, centeredX(footer, 8), 14, 8, "1 1 1");
  });
  return pages;
};

const concatBuffers = (parts) => Buffer.concat(parts.map((part) => Buffer.isBuffer(part) ? part : Buffer.from(part, "ascii")));
const addPdfObject = (objects, value) => {
  objects.push(Buffer.isBuffer(value) ? value : Buffer.from(value, "ascii"));
  return objects.length;
};
const imageObject = (data, { width, height, gray, softMaskId }) => {
  const colors = gray ? 1 : 3;
  const softMask = softMaskId ? ` /SMask ${softMaskId} 0 R` : "";
  const dictionary = Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace ${gray ? "/DeviceGray" : "/DeviceRGB"} /BitsPerComponent 8 /Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors ${colors} /BitsPerComponent 8 /Columns ${width} >>${softMask} /Length ${data.length} >>\nstream\n`, "ascii");
  return concatBuffers([dictionary, data, Buffer.from("\nendstream", "ascii")]);
};

export const renderInvoicePdf = (invoice, { orderNumber = "" } = {}) => {
  const logo = loadLogoImages();
  const pages = buildInvoicePages(invoice, orderNumber, logo);
  const objects = [];
  const catalogId = addPdfObject(objects, "");
  const pagesId = addPdfObject(objects, "");
  const regularFontId = addPdfObject(objects, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const boldFontId = addPdfObject(objects, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");
  let logoMaskId = null;
  let logoImageId = null;
  if (logo) {
    logoMaskId = addPdfObject(objects, imageObject(logo.alpha, { ...logo, gray: true }));
    logoImageId = addPdfObject(objects, imageObject(logo.rgb, { ...logo, softMaskId: logoMaskId }));
  }
  const pageIds = [];
  for (const page of pages) {
    const content = Buffer.from(page.join("\n"), "ascii");
    const contentId = addPdfObject(objects, concatBuffers([
      Buffer.from(`<< /Length ${content.length} >>\nstream\n`, "ascii"),
      content,
      Buffer.from("\nendstream", "ascii"),
    ]));
    const pageId = addPdfObject(objects, "");
    pageIds.push({ pageId, contentId });
  }
  objects[catalogId - 1] = Buffer.from(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`, "ascii");
  objects[pagesId - 1] = Buffer.from(`<< /Type /Pages /Kids [${pageIds.map(({ pageId }) => `${pageId} 0 R`).join(" ")}] /Count ${pageIds.length} >>`, "ascii");
  for (const { pageId, contentId } of pageIds) {
    const logoResource = logoImageId ? ` /XObject << /Logo ${logoImageId} 0 R >>` : "";
    objects[pageId - 1] = Buffer.from(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 ${regularFontId} 0 R /F2 ${boldFontId} 0 R >>${logoResource} >> /Contents ${contentId} 0 R >>`, "ascii");
  }
  const chunks = [Buffer.from("%PDF-1.4\n", "ascii")];
  const offsets = [0];
  let position = chunks[0].length;
  objects.forEach((object, index) => {
    const prefix = Buffer.from(`${index + 1} 0 obj\n`, "ascii");
    const suffix = Buffer.from("\nendobj\n", "ascii");
    offsets.push(position);
    chunks.push(prefix, object, suffix);
    position += prefix.length + object.length + suffix.length;
  });
  const xrefOffset = position;
  const xref = [
    `xref\n0 ${objects.length + 1}`,
    "0000000000 65535 f ",
    ...offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n `),
  ].join("\n");
  chunks.push(Buffer.from(`${xref}\ntrailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`, "ascii"));
  return Buffer.concat(chunks);
};
