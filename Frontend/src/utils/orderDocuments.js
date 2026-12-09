import logoUrl from '../assets/Nishree Attire Navbar Logo.webp';

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MAROON = '0.329 0.063 0.153';
const BURGUNDY = '0.239 0.043 0.110';
const GOLD = '0.722 0.584 0.353';
const PEACH = '0.973 0.851 0.804';
const IVORY = '0.996 0.988 0.973';
const INK = '0.180 0.125 0.145';
const MUTED = '0.420 0.335 0.365';

const cleanText = (value) => String(value ?? '')
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^\x20-\x7E]/g, '');
const escapePdfText = (value) => cleanText(value).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
const amount = (value) => `INR ${(Number(value) || 0).toFixed(2)}`;
const invoiceDate = (value) => value ? new Date(value).toLocaleDateString('en-IN') : '—';
const colorText = (value) => escapePdfText(value);
const textWidth = (value, size) => cleanText(value).length * size * 0.51;
const alignRight = (value, right, size) => right - textWidth(value, size);
const alignCenter = (value, size) => (PAGE_WIDTH - textWidth(value, size)) / 2;
const wrap = (value, limit = 68) => {
  const words = cleanText(value).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    if (line && `${line} ${word}`.length > limit) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
};

const loadLogo = async () => {
  try {
    const image = new Image();
    image.src = logoUrl;
    await image.decode();
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 320 / image.naturalWidth);
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const context = canvas.getContext('2d');
    context.fillStyle = '#541027';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const encoded = atob(canvas.toDataURL('image/jpeg', 0.9).split(',')[1]);
    return {
      bytes: Uint8Array.from(encoded, (character) => character.charCodeAt(0)),
      width: canvas.width,
      height: canvas.height,
    };
  } catch {
    return null;
  }
};

const ascii = (value) => new TextEncoder().encode(value);
const concat = (parts) => {
  const length = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
};

const createInvoicePdf = async (order, storeSettings = {}) => {
  const logo = await loadLogo();
  const seller = order.sellerDetails || {};
  const storeName = seller.storeName || storeSettings.storeName || 'Nishree Attire';
  const sellerAddress = seller.address || storeSettings.businessAddress || storeSettings.address || '';
  const sellerGstin = seller.gstin || storeSettings.gstin || '';
  const billingAddress = order.billingAddress || order.shippingAddress || {};
  const shippingAddress = order.shippingAddress || {};
  const productSubtotal = Math.max(0, Number(order.subtotal || 0));
  const discount = Math.max(0, Number(order.discountAmount || 0));
  const shipping = Math.max(0, Number(order.shippingAmount || 0));
  const currentPricing = Math.abs(Number(order.totalAmount || 0) - (Math.max(0, productSubtotal - discount) + shipping)) < 0.02;
  const pages = [];
  let page = [];
  let y = 680;

  const addText = (value, x, top, size = 9, color = INK, font = 'F1') => {
    page.push(`BT /${font} ${size} Tf ${color} rg 1 0 0 1 ${x.toFixed(2)} ${top.toFixed(2)} Tm (${colorText(value)}) Tj ET`);
  };
  const addRect = (x, bottom, width, height, color) => page.push(`q ${color} rg ${x} ${bottom} ${width} ${height} re f Q`);
  const addLine = (x1, y1, x2, y2, color = MAROON, width = 0.7) => page.push(`q ${color} RG ${width} w ${x1} ${y1} m ${x2} ${y2} l S Q`);
  const addParagraph = (value, x, top, size = 9, color = INK, maxChars = 62) => {
    const lines = wrap(value, maxChars);
    lines.forEach((line, index) => addText(line, x, top - index * (size + 3), size, color));
    return lines.length * (size + 3);
  };
  const startPage = (continued = false) => {
    page = [];
    pages.push(page);
    y = 680;
    addRect(0, 692, PAGE_WIDTH, 150, MAROON);
    if (logo) {
      const logoHeight = 53;
      const logoWidth = logoHeight * logo.width / logo.height;
      page.push(`q ${logoWidth.toFixed(2)} 0 0 ${logoHeight} ${((PAGE_WIDTH - logoWidth) / 2).toFixed(2)} 778 cm /Logo Do Q`);
    }
    addText(storeName, alignCenter(storeName, 15), 757, 15, IVORY, 'F2');
    const title = continued ? 'ORDER BILLING SUMMARY · CONTINUED' : 'ORDER BILLING SUMMARY';
    addText(title, alignCenter(title, 9), 738, 9, GOLD, 'F2');
    if (sellerAddress) addText(sellerAddress, alignCenter(sellerAddress, 7), 721, 7, IVORY);
    if (sellerGstin) {
      const gstinText = `GSTIN: ${sellerGstin}`;
      addText(gstinText, alignCenter(gstinText, 7), 708, 7, IVORY);
    }
    addLine(42, 692, 553, 692, GOLD, 1.5);
  };
  const ensureSpace = (height, continued = true) => {
    if (y - height < 55) {
      startPage(continued);
      if (continued) addTableHeading();
    }
  };
  const addTableHeading = () => {
    addText('ITEMS', 48, y, 10, MAROON, 'F2');
    y -= 19;
    addRect(46, y - 7, 503, 21, PEACH);
    addText('PRODUCT / HSN', 52, y, 8, MAROON, 'F2');
    addText('QTY', 340, y, 8, MAROON, 'F2');
    addText('UNIT PRICE', 386, y, 8, MAROON, 'F2');
    addText('AMOUNT', 483, y, 8, MAROON, 'F2');
    y -= 21;
  };
  const addFooter = (pageCommands, pageIndex, count) => {
    pageCommands.push(`q ${BURGUNDY} rg 0 0 ${PAGE_WIDTH} 34 re f Q`);
    const footer = `${storeName}  ·  Page ${pageIndex + 1} of ${count}`;
    pageCommands.push(`BT /F1 8 Tf 1 1 1 rg 1 0 0 1 ${alignCenter(footer, 8).toFixed(2)} 14 Tm (${colorText(footer)}) Tj ET`);
  };

  startPage();
  const invoiceNumber = order.invoiceNumber || order.orderNumber || order._id || 'Order';
  addText(`Invoice / order: ${invoiceNumber}`, 48, y, 9, MAROON, 'F2');
  addText(`Date: ${invoiceDate(order.createdAt)}`, 390, y, 9, MUTED);
  y -= 18;

  const cardY = y - 57;
  addRect(46, cardY, 244, 50, '0.996 0.970 0.957');
  addRect(305, cardY, 244, 50, '0.996 0.970 0.957');
  addText('BILL TO', 54, y - 13, 8, MAROON, 'F2');
  addText('SHIP TO', 313, y - 13, 8, MAROON, 'F2');
  const addressLine = (address) => [
    address.fullName,
    address.addressLine1,
    address.addressLine2,
    [address.city, address.state, address.postalCode].filter(Boolean).join(', '),
    address.country,
  ].filter(Boolean).join(', ');
  addParagraph(addressLine(billingAddress) || order.customerName || 'Customer', 54, y - 27, 8, INK, 42);
  addParagraph(addressLine(shippingAddress) || 'Delivery address not recorded', 313, y - 27, 8, INK, 42);
  y = cardY - 22;
  addTableHeading();

  for (const item of order.items || []) {
    const title = `${item.productName || item.name || 'Product'}${item.hsnCode ? ` · HSN ${item.hsnCode}` : ''}`;
    const titleLines = wrap(title, 42);
    const rowHeight = Math.max(27, titleLines.length * 11 + 12);
    ensureSpace(rowHeight + 24, true);
    titleLines.forEach((line, index) => addText(line, 52, y - 10 - index * 11, 8, INK));
    addText(String(item.quantity || 0), 343, y - 10, 8, INK);
    addText(amount(item.unitPrice), 382, y - 10, 8, INK);
    addText(amount(item.lineTotal), 477, y - 10, 8, MAROON, 'F2');
    y -= rowHeight;
    addLine(46, y, 549, y, '0.780 0.549 0.596', 0.35);
  }

  ensureSpace(152, false);
  y -= 14;
  const totalLabel = (label, value, bold = false) => {
    const font = bold ? 'F2' : 'F1';
    const size = bold ? 10 : 9;
    addText(label, 315, y, size, bold ? MAROON : INK, font);
    const amountText = amount(value);
    addText(amountText, alignRight(amountText, 545, size), y, size, MAROON, font);
    y -= bold ? 18 : 15;
  };
  totalLabel('Products', productSubtotal);
  if (discount > 0) totalLabel('Discount', -discount);
  totalLabel('Delivery charge', shipping);
  totalLabel(currentPricing ? 'FINAL PAYABLE AMOUNT' : 'AMOUNT PAID / RECORDED', order.totalAmount, true);
  y -= 6;
  addLine(315, y, 549, y, MAROON, 1.5);
  y -= 18;
  addText(`Payment: ${String(order.paymentMethod || '—').replaceAll('_', ' ')} · ${String(order.paymentStatus || 'pending').replaceAll('_', ' ')}`, 48, y, 8, MUTED);
  y -= 13;
  if (order.paymentDetails?.transactionId) {
    addText(`Transaction reference: ${order.paymentDetails.transactionId}`, 48, y, 8, MUTED);
    y -= 13;
  }
  if (!currentPricing) {
    addParagraph('This receipt reflects the recorded amount for this order.', 48, y, 7, MUTED);
    y -= 12;
  }
  addParagraph('This billing summary is not a statutory GST tax invoice.', 48, y, 7, MUTED);

  pages.forEach((pageCommands, index) => addFooter(pageCommands, index, pages.length));
  const objects = [];
  const addObject = (value) => { objects.push(value); return objects.length; };
  const catalogId = addObject('');
  const pagesId = addObject('');
  const fontId = addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const boldFontId = addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
  let logoId = null;
  if (logo) {
    const imageStream = concat([
      ascii(`<< /Type /XObject /Subtype /Image /Width ${logo.width} /Height ${logo.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${logo.bytes.length} >>\nstream\n`),
      logo.bytes,
      ascii('\nendstream'),
    ]);
    logoId = addObject(imageStream);
  }
  const pageIds = [];
  for (const pageCommands of pages) {
    const stream = ascii(pageCommands.join('\n'));
    const contentId = addObject(concat([
      ascii(`<< /Length ${stream.length} >>\nstream\n`),
      stream,
      ascii('\nendstream'),
    ]));
    const pageId = addObject('');
    pageIds.push({ pageId, contentId });
  }
  objects[catalogId - 1] = ascii(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  objects[pagesId - 1] = ascii(`<< /Type /Pages /Kids [${pageIds.map(({ pageId }) => `${pageId} 0 R`).join(' ')}] /Count ${pageIds.length} >>`);
  for (const { pageId, contentId } of pageIds) {
    const xObject = logoId ? ` /XObject << /Logo ${logoId} 0 R >>` : '';
    objects[pageId - 1] = ascii(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 ${fontId} 0 R /F2 ${boldFontId} 0 R >>${xObject} >> /Contents ${contentId} 0 R >>`);
  }

  const chunks = [ascii('%PDF-1.4\n')];
  const offsets = [0];
  let position = chunks[0].length;
  objects.forEach((object, index) => {
    const prefix = ascii(`${index + 1} 0 obj\n`);
    const suffix = ascii('\nendobj\n');
    offsets.push(position);
    chunks.push(prefix, object, suffix);
    position += prefix.length + object.length + suffix.length;
  });
  const xrefOffset = position;
  const xref = [
    `xref\n0 ${objects.length + 1}`,
    '0000000000 65535 f ',
    ...offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n `),
  ].join('\n');
  chunks.push(ascii(`${xref}\ntrailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`));
  return new Blob([concat(chunks)], { type: 'application/pdf' });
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

const safeFilename = (value) => cleanText(value).replace(/[^a-zA-Z0-9._-]+/g, '-');

export const downloadInvoicePdf = async (order, storeSettings) => {
  const filename = `Nishree-invoice-${safeFilename(order.invoiceNumber || order.orderNumber || order._id)}.pdf`;
  downloadBlob(await createInvoicePdf(order, storeSettings), filename);
};

export const downloadOrderSummary = (order) => {
  const productSubtotal = Math.max(0, Number(order.subtotal || 0));
  const discount = Math.max(0, Number(order.discountAmount || 0));
  const shipping = Math.max(0, Number(order.shippingAmount || 0));
  const currentPricing = Math.abs(Number(order.totalAmount || 0) - (Math.max(0, productSubtotal - discount) + shipping)) < 0.02;
  const lines = [
    'NISHREE ATTIRE · ORDER SUMMARY',
    `Order: ${order.invoiceNumber || order.orderNumber || order._id}`,
    `Date: ${invoiceDate(order.createdAt)}`,
    '',
    'ITEMS',
    ...(order.items || []).flatMap((item) => [
      `${item.productName || item.name || 'Product'}${item.hsnCode ? ` · HSN ${item.hsnCode}` : ''}`,
      `  Quantity: ${item.quantity} · Unit price: ${amount(item.unitPrice)} · Amount: ${amount(item.lineTotal)}`,
    ]),
    '',
    `Products: ${amount(productSubtotal)}`,
    ...(discount > 0 ? [`Discount: -${amount(discount)}`] : []),
    `Delivery charge: ${amount(shipping)}`,
    `${currentPricing ? 'Final payable amount' : 'Amount paid / recorded'}: ${amount(order.totalAmount)}`,
    `Payment: ${order.paymentMethod || '—'} · ${order.paymentStatus || 'pending'}`,
  ];
  downloadBlob(new Blob([lines.join('\r\n')], { type: 'text/plain;charset=utf-8' }), `Nishree-order-${safeFilename(order.orderNumber || order._id)}-summary.txt`);
};
