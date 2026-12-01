const cleanText = (value) => String(value ?? '')
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^\x20-\x7E]/g, '');

const money = (value) => `INR ${(Number(value) || 0).toFixed(2)}`;
const invoiceDate = (value) => value ? new Date(value).toLocaleDateString('en-IN') : '—';

const addressLines = (address = {}) => [
  address.fullName,
  address.addressLine1,
  address.addressLine2,
  address.landmark,
  [address.city, address.state, address.postalCode].filter(Boolean).join(', '),
  address.country,
  address.phone ? `Phone: ${address.phone}` : '',
].filter(Boolean);

const invoiceLines = (order, storeSettings = {}) => {
  const storeName = typeof storeSettings === 'string' ? storeSettings : storeSettings.storeName;
  const hasTaxBreakup = Number(order.taxAmount) > 0;
  const hasTaxInvoiceDetails = hasTaxBreakup
    && Boolean(order.sellerDetails?.gstin || storeSettings.gstin)
    && (order.items || []).every((item) => Boolean(item.hsnCode));
  const invoiceNumber = order.invoiceNumber || order.orderNumber || order._id;
  const lines = [
    storeName || 'Nishree Attire',
    hasTaxInvoiceDetails ? 'GST TAX INVOICE' : 'ORDER SUMMARY — GST DETAILS INCOMPLETE',
    `Invoice No: ${invoiceNumber}`,
    `Order date: ${invoiceDate(order.createdAt)}`,
    `Seller address: ${order.sellerDetails?.address || (typeof storeSettings === 'object' ? storeSettings.businessAddress : '') || 'Not configured'}`,
    `Seller GSTIN: ${order.sellerDetails?.gstin || (typeof storeSettings === 'object' ? storeSettings.gstin : '') || 'Not configured'}`,
    `Customer: ${order.customerName || order.shippingAddress?.fullName || ''}`,
    `Email: ${order.customerEmail || ''}`,
    '',
    'BILL TO',
    ...addressLines(order.billingAddress || order.shippingAddress),
    '',
    'SHIP TO',
    ...addressLines(order.shippingAddress),
    '',
    'ITEMS',
  ];

  for (const [index, item] of (order.items || []).entries()) {
    lines.push(`${index + 1}. ${item.productName || 'Product'}${item.categoryName ? ` (${item.categoryName})` : ''} | HSN: ${item.hsnCode || 'Not provided'}`);
    if (item.variantName) lines.push(`   Option: ${item.variantName}`);
    lines.push(`   SKU: ${item.sku || '—'} | Qty: ${item.quantity} | Unit: ${money(item.unitPrice)}`);
    if (Number(item.discountAmount) > 0) lines.push(`   Item discount: ${money(item.discountAmount)}`);
    lines.push(`   Line total: ${money(item.lineTotal)}`, '');
  }

  lines.push(
    'ORDER TOTALS',
    `Taxable value: ${money(Number(order.subtotal) - Number(order.discountAmount || 0))}`,
    `Discount: -${money(order.discountAmount)}`,
    `Shipping: ${money(order.shippingAmount)}`,
    `COD fee: ${money(order.codFee)}`,
    `Payment gateway / platform fee: ${money(order.platformFee)}`,
    `CGST (2.5%): ${money(order.cgstAmount)}`,
    `SGST (2.5%): ${money(order.sgstAmount)}`,
    `IGST (5%): ${money(order.igstAmount)}`,
    ...(hasTaxInvoiceDetails ? [] : ['GSTIN, HSN, or GST breakup is incomplete; this document is not a GST tax invoice.']),
    `Total: ${money(order.totalAmount)}`,
    '',
    `Payment method: ${order.paymentMethod || '—'}`,
    `Payment status: ${order.paymentStatus || '—'}`,
    `Payment transaction: ${order.paymentDetails?.transactionId || '—'}`,
    `Payment date: ${invoiceDate(order.paymentDetails?.paidAt)}`,
    `Order status: ${String(order.orderStatus || '—').replaceAll('_', ' ')}`,
    '',
    `Authorized signatory for ${storeName || 'Nishree Attire'}.`,
    'Thank you for shopping with Nishree Attire.',
  );
  return lines.flatMap((line) => {
    const text = cleanText(line);
    if (text.length <= 88) return [text];
    const wrapped = [];
    let remaining = text;
    while (remaining.length > 88) {
      let splitAt = remaining.lastIndexOf(' ', 88);
      if (splitAt < 1) splitAt = 88;
      wrapped.push(remaining.slice(0, splitAt));
      remaining = `  ${remaining.slice(splitAt).trimStart()}`;
    }
    wrapped.push(remaining);
    return wrapped;
  });
};

const escapePdfText = (text) => text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

const makePdfBlob = (lines) => {
  const pageLines = [];
  for (let index = 0; index < lines.length; index += 48) pageLines.push(lines.slice(index, index + 48));
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pageLines.map((_, index) => `${4 + index * 2} 0 R`).join(' ')}] /Count ${pageLines.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];

  pageLines.forEach((page, pageIndex) => {
    const pageObjectId = 4 + pageIndex * 2;
    const contentObjectId = pageObjectId + 1;
    const commands = page.map((line, index) => {
      const fontSize = index === 0 ? 16 : index === 1 ? 12 : 9;
      const y = 780 - index * 15;
      return `BT /F1 ${fontSize} Tf 48 ${y} Td (${escapePdfText(line)}) Tj ET`;
    });
    commands.push(`BT /F1 8 Tf 48 28 Td (Page ${pageIndex + 1} of ${pageLines.length}) Tj ET`);
    const stream = commands.join('\n');
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentObjectId} 0 R >>`);
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });

  let document = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(document.length);
    document += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = document.length;
  document += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) document += `${String(offset).padStart(10, '0')} 00000 n \n`;
  document += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return new Blob([document], { type: 'application/pdf' });
};

const downloadBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const createInvoicePdf = (order, storeSettings) => makePdfBlob(invoiceLines(order, storeSettings));

export const downloadInvoicePdf = (order, storeSettings) => {
  const filename = `Nishree-invoice-${cleanText(order.invoiceNumber || order.orderNumber || order._id).replace(/\s+/g, '-')}.pdf`;
  downloadBlob(createInvoicePdf(order, storeSettings), filename);
};

export const downloadOrderSummary = (order) => {
  const lines = invoiceLines(order, 'Nishree Attire · Order summary');
  downloadBlob(new Blob([lines.join('\r\n')], { type: 'text/plain;charset=utf-8' }), `Nishree-order-${cleanText(order.orderNumber || order._id).replace(/\s+/g, '-')}-summary.txt`);
};
