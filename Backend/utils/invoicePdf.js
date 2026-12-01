const formatAmount = (value) => {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount.toFixed(2) : "0.00";
};

const pdfSafeText = (value) =>
  String(value ?? "")
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, "?")
    .replace(/[()\\]/g, "\\$&")
    .slice(0, 180);

const wrap = (value, width = 88) => {
  const words = String(value ?? "").split(/\s+/).filter(Boolean);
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

const buildInvoiceLines = (invoice, orderNumber) => {
  const draft = invoice.status !== "issued";
  const documentText = [
    invoice.customerName,
    invoice.customerPhone,
    invoice.sellerDetails?.storeName,
    invoice.sellerDetails?.address,
    invoice.billingAddress?.addressLine1,
    invoice.billingAddress?.city,
    invoice.billingAddress?.state,
    ...invoice.items.map((item) => item.productName),
  ].filter(Boolean);
  const hasUnsupportedCharacters = documentText.some((value) =>
    /[^\x20-\x7E]/.test(String(value))
  );
  const documentDate = new Date(
    draft
      ? invoice.createdAt || Date.now()
      : invoice.issuedAt || Date.now()
  )
    .toISOString()
    .slice(0, 10);
  const lines = [
    draft ? "DRAFT BILLING COPY - NOT A TAX INVOICE" : "INVOICE",
    `${draft ? "Draft reference" : "Invoice number"}: ${invoice.invoiceNumber || "Pending"}`,
    `Order: ${orderNumber || "N/A"}`,
    `${draft ? "Created" : "Issued"}: ${documentDate}`,
    "",
    `Seller: ${invoice.sellerDetails?.storeName || "Nishree Attire"}`,
    ...wrap(invoice.sellerDetails?.address || "Seller address not configured"),
    `Customer: ${invoice.customerName || "Customer"}`,
    `Phone: ${invoice.customerPhone || "N/A"}`,
    ...wrap([
      invoice.billingAddress?.addressLine1,
      invoice.billingAddress?.addressLine2,
      invoice.billingAddress?.city,
      invoice.billingAddress?.state,
      invoice.billingAddress?.postalCode,
    ].filter(Boolean).join(", ")),
    "",
    "ITEMS",
    "Description | Qty | Unit Price (INR) | Line Total (INR)",
    ...invoice.items.flatMap((item) => [
      ...wrap(item.productName || "Item"),
      `  ${item.quantity} | ${formatAmount(item.unitPrice)} | ${formatAmount(item.lineTotal)}`,
    ]),
    "",
    `Recorded subtotal: INR ${formatAmount(invoice.subtotal)}`,
    `Shipping: INR ${formatAmount(invoice.shippingAmount)}`,
    `COD fee: INR ${formatAmount(invoice.codFee)}`,
    `Platform fee: INR ${formatAmount(invoice.platformFee)}`,
    `Recorded total: INR ${formatAmount(invoice.totalAmount)}`,
    `Payment status: ${invoice.paymentStatus || "pending"}`,
    "",
    draft
      ? "Tax particulars, HSN, rates, seller GSTIN, and invoice issue timing are not confirmed."
      : `GSTIN: ${invoice.sellerDetails?.gstin || "Not provided"}`,
    draft
      ? "This document is a draft order billing copy, not a statutory tax invoice."
      : "Retain this invoice with the corresponding order records.",
    ...(hasUnsupportedCharacters
      ? ["Some non-ASCII characters are shown as '?' because the current embedded PDF font is limited."]
      : []),
  ];

  return lines.flatMap((line) => wrap(line));
};

const createPageStream = (lines) => {
  const commands = ["BT", "/F1 10 Tf", "48 794 Td", "14 TL"];
  for (const line of lines) {
    commands.push(`(${pdfSafeText(line)}) Tj`, "T*");
  }
  commands.push("ET");
  return `${commands.join("\n")}\n`;
};

export const renderInvoicePdf = (invoice, { orderNumber = "" } = {}) => {
  const lines = buildInvoiceLines(invoice, orderNumber);
  const pageLines = [];
  for (let index = 0; index < lines.length; index += 52) {
    pageLines.push(lines.slice(index, index + 52));
  }

  const objects = [];
  const addObject = (value) => {
    objects.push(Buffer.from(value, "ascii"));
    return objects.length;
  };

  const catalogId = addObject("");
  const pagesId = addObject("");
  const fontId = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const pageIds = [];

  for (const page of pageLines) {
    const stream = Buffer.from(createPageStream(page), "ascii");
    const contentId = addObject(
      `<< /Length ${stream.length} >>\nstream\n${stream.toString("ascii")}endstream`
    );
    const pageId = addObject("");
    pageIds.push({ pageId, contentId });
  }

  objects[catalogId - 1] = Buffer.from(
    `<< /Type /Catalog /Pages ${pagesId} 0 R >>`,
    "ascii"
  );
  objects[pagesId - 1] = Buffer.from(
    `<< /Type /Pages /Kids [${pageIds.map(({ pageId }) => `${pageId} 0 R`).join(" ")}] /Count ${pageIds.length} >>`,
    "ascii"
  );

  for (const { pageId, contentId } of pageIds) {
    objects[pageId - 1] = Buffer.from(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`,
      "ascii"
    );
  }

  const chunks = [Buffer.from("%PDF-1.4\n", "ascii")];
  const offsets = [0];
  let position = chunks[0].length;
  for (const [index, object] of objects.entries()) {
    offsets.push(position);
    const prefix = Buffer.from(`${index + 1} 0 obj\n`, "ascii");
    const suffix = Buffer.from("\nendobj\n", "ascii");
    chunks.push(prefix, object, suffix);
    position += prefix.length + object.length + suffix.length;
  }

  const xrefOffset = position;
  const xref = [
    `xref\n0 ${objects.length + 1}`,
    "0000000000 65535 f ",
    ...offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n `),
  ].join("\n");
  const trailer = `\ntrailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(Buffer.from(`${xref}\n${trailer}`, "ascii"));
  return Buffer.concat(chunks);
};
