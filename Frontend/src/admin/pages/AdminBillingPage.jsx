import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowDownToLine, ArrowRight, Calculator, CalendarDays, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, Clock3, FileText, MapPin, PackageCheck, Printer, Save, Search, Settings2, ShoppingBag, Sparkles, Truck, UserRound, WalletCards } from 'lucide-react';
import { toast } from 'sonner';
import { adminApi } from '../adminApi';
import { calculateCheckoutBreakdown } from '../../utils/indiaTax';
import { PrintableBrandFooter, PrintableBrandHeader } from '../../components/PrintableBranding';
import '../../components/PrintableDocuments.css';
import './AdminBillingPage.css';

const paths = [
  ['quick-bill', 'Quick bill'],
  ['invoices', 'Invoices'],
  ['labels', 'Shipping labels'],
  ['reports', 'GST reports'],
  ['settings', 'Tax settings'],
  ['credit-notes', 'Credit notes'],
  ['transactions', 'Transactions'],
];
const initialSettings = {
  storeName: 'Nishree Attire', address: 'Chennai, Tamil Nadu, India', state: 'Tamil Nadu', gstin: '',
  localMin: 70, localMax: 80, interstateMin: 80, interstateMax: 100,
  invoicePrefix: 'INV', hsnCotton: '5208 / 5209', hsnSilk: '5007', hsnSynthetic: '5407 / 5408',
};
const settingsForForm = (settings) => ({
  storeName: settings.storeName,
  address: settings.address,
  state: settings.state,
  gstin: settings.gstin,
  invoicePrefix: settings.invoicePrefix,
  localMin: settings.delivery?.localMin,
  localMax: settings.delivery?.localMax,
  interstateMin: settings.delivery?.interstateMin,
  interstateMax: settings.delivery?.interstateMax,
  hsnCotton: settings.hsnCodes?.cotton,
  hsnSilk: settings.hsnCodes?.silk,
  hsnSynthetic: settings.hsnCodes?.synthetic,
});
const invoiceFromApi = (invoice) => ({
  id: String(invoice._id),
  dbInvoiceId: String(invoice._id),
  orderId: invoice.order ? String(invoice.order._id || invoice.order) : null,
  invoiceNumber: invoice.invoiceNumber,
  date: invoice.issuedAt,
  customerName: invoice.customerName,
  phone: invoice.customerPhone,
  address: invoice.shippingAddress || {},
  state: invoice.shippingAddress?.state || '',
  items: (invoice.items || []).map((item) => ({
    name: item.productName,
    hsn: item.hsnCode,
    quantity: item.quantity,
    rate: item.unitPrice,
    lineTotal: item.lineTotal,
  })),
  productSubtotal: Number(invoice.subtotal || 0),
  discount: Number(invoice.discountAmount || 0),
  taxableValue: Math.max(0, Number(invoice.subtotal || 0) - Number(invoice.discountAmount || 0) - Number(invoice.taxAmount || 0)),
  shipping: Number(invoice.shippingAmount || 0),
  cgst: Number(invoice.cgstAmount || 0),
  sgst: Number(invoice.sgstAmount || 0),
  igst: Number(invoice.igstAmount || 0),
  total: Number(invoice.totalAmount || 0),
  paymentMethod: invoice.paymentMethod,
  paymentStatus: invoice.paymentStatus,
  source: invoice.customOrder ? 'Custom order' : 'Website',
});
const invoiceStatusKey = (status) => {
  const value = String(status || 'pending').trim().toLowerCase();
  return ['paid', 'pending', 'failed', 'refunded', 'partially_refunded'].includes(value) ? value : 'other';
};
const invoiceStatusLabel = (status) => {
  const value = invoiceStatusKey(status);
  return value === 'other' ? String(status || 'Pending').replaceAll('_', ' ') : value.replaceAll('_', ' ');
};
const invoiceDateLabel = (value) => {
  const date = new Date(value);
  return value && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : 'Date unavailable';
};
const invoicePaymentLabel = (method) => String(method || '').toLowerCase() === 'cod' ? 'Cash on delivery' : 'Prepaid';
const rupees = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const labelAddressLine = (address = {}) => {
  const seen = new Set();
  return [
    address?.addressLine1,
    address?.addressLine2,
    address?.landmark ? `Near ${address.landmark}` : '',
    address?.city,
    address?.postalCode,
    address?.state,
  ]
    .flatMap((value) => String(value || '').split(/[,\n]+/).map((part) => part.trim()))
    .filter((part) => {
      const normalized = part.toLowerCase();
      if (!normalized || seen.has(normalized)) return false;
      seen.add(normalized);
      return true;
    })
    .join(', ');
};
const labelAddressNeedsReview = (invoice) => (
  !invoice.address?.addressLine1
  || !invoice.address?.city
  || !invoice.address?.postalCode
  || !invoice.phone
);
const nowDate = () => new Date().toISOString().slice(0, 10);
const dateRangeLabel = (from, to) => (
  from && to ? `${from} – ${to}` : from ? `From ${from}` : to ? `Through ${to}` : 'All dates'
);
const dateInputValue = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const reportDatePresets = (currentDate = new Date()) => {
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const today = dateInputValue(currentDate);
  const financialYearStart = new Date(month >= 3 ? year : year - 1, 3, 1);
  const previousMonthStart = new Date(year, month - 1, 1);
  const previousMonthEnd = new Date(year, month, 0);
  const currentMonthStart = new Date(year, month, 1);
  const startYear = financialYearStart.getFullYear();
  return [
    { id: 'all', label: 'All dates', from: '', to: '' },
    { id: 'month', label: 'This month', from: dateInputValue(currentMonthStart), to: today },
    { id: 'previous-month', label: 'Last month', from: dateInputValue(previousMonthStart), to: dateInputValue(previousMonthEnd) },
    { id: 'financial-year', label: `FY ${startYear}-${String(startYear + 1).slice(-2)}`, from: dateInputValue(financialYearStart), to: today },
  ];
};
const friendlyReportDate = (value) => {
  if (!value) return '';
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};
const reportRangeLabel = (from, to) => (
  from && to ? `${friendlyReportDate(from)} – ${friendlyReportDate(to)}`
    : from ? `From ${friendlyReportDate(from)}`
      : to ? `Through ${friendlyReportDate(to)}` : 'All dates'
);
const makeCsv = (rows) => {
  const quote = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
  return rows.map((row) => row.map(quote).join(',')).join('\r\n');
};

async function loadAllAdminPages(request, resultKey) {
  const firstPage = await request({ page: 1, limit: 100 });
  const totalPages = Math.max(1, Number(firstPage.pagination?.totalPages) || 1);
  const records = [...(firstPage[resultKey] || [])];
  const pageBatchSize = 4;

  for (let firstPageNumber = 2; firstPageNumber <= totalPages; firstPageNumber += pageBatchSize) {
    const pageNumbers = Array.from(
      { length: Math.min(pageBatchSize, totalPages - firstPageNumber + 1) },
      (_, index) => firstPageNumber + index,
    );
    const pages = await Promise.all(pageNumbers.map((page) => request({ page, limit: 100 })));
    pages.forEach((result) => records.push(...(result[resultKey] || [])));
  }

  return [...new Map(records.map((record) => [String(record._id), record])).values()];
}

function downloadCsv(filename, rows) {
  const blob = new Blob([makeCsv(rows)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function invoiceForOrder(order, index) {
  return {
    id: order._id,
    orderId: String(order._id),
    invoiceNumber: order.invoiceNumber || order.invoice?.invoiceNumber || order.orderNumber || `WEB-${String(index + 1).padStart(4, '0')}`,
    date: order.createdAt,
    customerName: order.customerName || order.shippingAddress?.fullName || 'Customer',
    phone: order.customerPhone || order.shippingAddress?.phone || '',
    address: order.shippingAddress || {},
    trackingNumber: order.shipment?.trackingNumber || '',
    carrier: order.shipment?.carrier || '',
    state: order.shippingAddress?.state || '',
    items: (order.items || []).map((item) => ({
      name: item.productName || item.product?.name || 'Saree',
      hsn: item.hsnCode || '',
      quantity: item.quantity || 1,
      rate: Number(item.unitPrice || 0),
      lineTotal: Number(item.lineTotal || 0),
    })),
    productSubtotal: Number(order.subtotal || 0),
    discount: Number(order.discountAmount || 0),
    taxableValue: Math.max(0, Number(order.subtotal || 0) - Number(order.discountAmount || 0) - Number(order.taxAmount || 0)),
    shipping: Number(order.shippingAmount || 0),
    cgst: Number(order.cgstAmount || 0),
    sgst: Number(order.sgstAmount || 0),
    igst: Number(order.igstAmount || 0),
    total: Number(order.totalAmount || 0),
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    source: 'Website',
  };
}

export default function AdminBillingPage() {
  const location = useLocation();
  const section = location.pathname.split('/').filter(Boolean).at(-1) || 'quick-bill';
  const [settings, setSettings] = useState(initialSettings);
  const [bills, setBills] = useState([]);
  const [credits, setCredits] = useState([]);
  const [loadedCreditLocation, setLoadedCreditLocation] = useState('');
  const [orders, setOrders] = useState([]);
  const [shipmentData, setShipmentData] = useState({ locationKey: '', records: [] });
  const [loadedRecordLocation, setLoadedRecordLocation] = useState('');
  const [recordError, setRecordError] = useState({ locationKey: '', message: '' });
  const [billingError, setBillingError] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [creditQuery, setCreditQuery] = useState('');
  const [creditStatusFilter, setCreditStatusFilter] = useState('all');
  const [creditInvoiceQuery, setCreditInvoiceQuery] = useState('');
  const [creatingCreditInvoice, setCreatingCreditInvoice] = useState('');
  const [transactionSearch, setTransactionSearch] = useState('');
  const [transactionFrom, setTransactionFrom] = useState('');
  const [transactionTo, setTransactionTo] = useState('');
  const [transactionStatus, setTransactionStatus] = useState('all');
  const [transactionMode, setTransactionMode] = useState('all');
  const [transactionPage, setTransactionPage] = useState(1);
  const [labelQuery, setLabelQuery] = useState('');
  const [labelPaymentFilter, setLabelPaymentFilter] = useState('all');
  const [labelPage, setLabelPage] = useState(1);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [reportPage, setReportPage] = useState(1);
  const [printRecord, setPrintRecord] = useState(null);
  const [savingBill, setSavingBill] = useState(false);
  const [labelLayout, setLabelLayout] = useState('thermal-4x6');
  const [form, setForm] = useState({ customerName: '', phone: '', address: '', city: '', postalCode: '', state: 'Tamil Nadu', productName: '', productType: 'silk', quantity: 1, rate: '', paymentMethod: 'cod', source: 'whatsapp' });
  const billingRecordsLoaded = loadedRecordLocation === location.key;
  const creditNotesLoaded = loadedCreditLocation === location.key;
  const billingRecordsError = recordError.locationKey === location.key ? recordError.message : '';

  useEffect(() => {
    let active = true;
    let pendingRecordRequests = 2;
    const markRecordRequestComplete = () => {
      pendingRecordRequests -= 1;
      if (active && pendingRecordRequests === 0) setLoadedRecordLocation(location.key);
    };
    const reportError = (error) => {
      if (active) setBillingError(error.response?.data?.message || 'Some billing records could not be loaded.');
    };
    const ordersRequest = section === 'reports'
      ? loadAllAdminPages(adminApi.orders, 'orders')
      : adminApi.orders({ page: 1, limit: 100 }).then((result) => result.orders || []);
    ordersRequest
      .then((records) => { if (active) setOrders(records); })
      .catch((error) => {
        if (active) {
          const message = error.response?.data?.message || 'Website orders could not be loaded.';
          setRecordError({ locationKey: location.key, message });
        }
      })
      .finally(markRecordRequestComplete);
    const invoicesRequest = section === 'reports'
      ? loadAllAdminPages(adminApi.billingInvoices, 'invoices')
      : adminApi.billingInvoices({ page: 1, limit: 100 }).then((result) => result.invoices || []);
    invoicesRequest
      .then((records) => { if (active) setBills(records.map(invoiceFromApi)); })
      .catch((error) => {
        if (active) setRecordError({ locationKey: location.key, message: error.response?.data?.message || 'Billing invoices could not be loaded.' });
        reportError(error);
      })
      .finally(markRecordRequestComplete);
    if (section === 'labels') {
      adminApi.shipments({ page: 1, limit: 100 })
        .then((result) => { if (active) setShipmentData({ locationKey: location.key, records: result.shipments || [] }); })
        .catch(reportError);
    }
    adminApi.taxSettings()
      .then((result) => { if (active) setSettings(settingsForForm(result)); })
      .catch(reportError);
    adminApi.creditNotes()
      .then((result) => { if (active) setCredits((result || []).map((note) => ({
        id: note.creditNoteNumber,
        invoiceNumber: note.invoice?.invoiceNumber || '',
        customerName: note.invoice?.customerName || 'Customer',
        amount: note.totalAmount,
        taxableValue: note.taxableValue || 0,
        tax: note.cgstAmount + note.sgstAmount + note.igstAmount,
        cgst: note.cgstAmount || 0,
        sgst: note.sgstAmount || 0,
        igst: note.igstAmount || 0,
        date: note.createdAt?.slice(0, 10),
        reason: note.reason,
        status: note.status || 'draft',
      }))); })
      .catch(reportError)
      .finally(() => { if (active) setLoadedCreditLocation(location.key); });
    return () => { active = false; };
  }, [location.key, section]);

  useEffect(() => {
    const clearBillingPrintState = () => document.body.classList.remove('admin-billing-printing');
    window.addEventListener('afterprint', clearBillingPrintState);
    return () => {
      window.removeEventListener('afterprint', clearBillingPrintState);
      clearBillingPrintState();
    };
  }, []);

  const printWithTemplate = (record, printType) => {
    setPrintRecord({ ...record, printType });
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        document.body.classList.add('admin-billing-printing');
        window.print();
      });
    });
  };

  const amount = Number(form.rate || 0) * Number(form.quantity || 0);
  const quote = calculateCheckoutBreakdown({
    productAmount: amount,
    state: form.state,
    localDeliveryMin: settings.localMin,
    localDeliveryMax: settings.localMax,
    interstateDeliveryMin: settings.interstateMin,
    interstateDeliveryMax: settings.interstateMax,
  });
  const shipmentByOrder = useMemo(() => new Map(
    (section === 'labels' && shipmentData.locationKey === location.key ? shipmentData.records : [])
      .map((shipment) => [String(shipment.order?._id || shipment.order), shipment]),
  ), [location.key, section, shipmentData]);
  const allInvoices = useMemo(() => [
    ...orders.filter((order) => !bills.some((invoice) => invoice.orderId === String(order._id)))
      .map((order, index) => invoiceForOrder({ ...order, shipment: shipmentByOrder.get(String(order._id)) }, index)),
    ...bills.map((bill) => ({ ...bill, source: `Custom · ${bill.source}` })),
  ], [orders, bills, shipmentByOrder]);
  const labelSummary = useMemo(() => {
    const codInvoices = allInvoices.filter((invoice) => String(invoice.paymentMethod || '').toLowerCase() === 'cod');
    return {
      total: allInvoices.length,
      codCount: codInvoices.length,
      codTotal: codInvoices.reduce((total, invoice) => total + Number(invoice.total || 0), 0),
      onlineCount: allInvoices.length - codInvoices.length,
      needsReview: allInvoices.filter(labelAddressNeedsReview).length,
    };
  }, [allInvoices]);
  const invoiceSummary = useMemo(() => {
    const paidInvoices = allInvoices.filter((invoice) => invoiceStatusKey(invoice.paymentStatus) === 'paid');
    const pendingInvoices = allInvoices.filter((invoice) => invoiceStatusKey(invoice.paymentStatus) === 'pending');
    return {
      count: allInvoices.length,
      billed: allInvoices.reduce((total, invoice) => total + Number(invoice.total || 0), 0),
      paidCount: paidInvoices.length,
      pendingCount: pendingInvoices.length,
      pendingTotal: pendingInvoices.reduce((total, invoice) => total + Number(invoice.total || 0), 0),
    };
  }, [allInvoices]);
  const matchingLabels = useMemo(() => {
    const searchTerm = labelQuery.trim().toLowerCase();
    return [...allInvoices]
      .filter((invoice) => {
        const searchableText = [
          invoice.invoiceNumber,
          invoice.orderId,
          invoice.customerName,
          invoice.phone,
          invoice.address?.addressLine1,
          invoice.address?.city,
          invoice.address?.postalCode,
        ].join(' ').toLowerCase();
        const paymentMethod = String(invoice.paymentMethod || '').toLowerCase() === 'cod' ? 'cod' : 'prepaid';
        return (!searchTerm || searchableText.includes(searchTerm))
          && (labelPaymentFilter === 'all' || paymentMethod === labelPaymentFilter);
      })
      .sort((first, second) => new Date(second.date || 0).getTime() - new Date(first.date || 0).getTime());
  }, [allInvoices, labelPaymentFilter, labelQuery]);
  const labelPageSize = 8;
  const labelPageCount = Math.max(1, Math.ceil(matchingLabels.length / labelPageSize));
  const currentLabelPage = Math.min(labelPage, labelPageCount);
  const paginatedLabels = matchingLabels.slice((currentLabelPage - 1) * labelPageSize, currentLabelPage * labelPageSize);
  const firstLabelIndex = matchingLabels.length ? ((currentLabelPage - 1) * labelPageSize) + 1 : 0;
  const lastLabelIndex = Math.min(currentLabelPage * labelPageSize, matchingLabels.length);
  const visibleInvoices = allInvoices.filter((invoice) => {
    const text = `${invoice.invoiceNumber} ${invoice.orderId} ${invoice.customerName} ${invoice.phone} ${invoice.source}`.toLowerCase();
    const date = String(invoice.date || '').slice(0, 10);
    const matchesDate = (!fromDate || date >= fromDate) && (!toDate || date <= toDate);
    const matchesStatus = !statusFilter || invoiceStatusKey(invoice.paymentStatus) === statusFilter;
    return text.includes(query.trim().toLowerCase()) && matchesDate && matchesStatus;
  }).sort((first, second) => new Date(second.date || 0).getTime() - new Date(first.date || 0).getTime());
  const transactionRangeInvalid = Boolean(transactionFrom && transactionTo && transactionFrom > transactionTo);
  const visibleTransactions = [...allInvoices]
    .filter((invoice) => {
      const date = String(invoice.date || '').slice(0, 10);
      const searchText = `${invoice.invoiceNumber} ${invoice.orderId} ${invoice.customerName} ${invoice.phone} ${invoice.source} ${invoice.paymentMethod}`.toLowerCase();
      const status = invoiceStatusKey(invoice.paymentStatus);
      const method = String(invoice.paymentMethod || '').toLowerCase() === 'cod' ? 'cod' : 'online';
      return !transactionRangeInvalid
        && searchText.includes(transactionSearch.trim().toLowerCase())
        && (!transactionFrom || Boolean(date) && date >= transactionFrom)
        && (!transactionTo || Boolean(date) && date <= transactionTo)
        && (transactionStatus === 'all' || status === transactionStatus)
        && (transactionMode === 'all' || method === transactionMode);
    })
    .sort((first, second) => new Date(second.date || 0).getTime() - new Date(first.date || 0).getTime());
  const transactionSummary = visibleTransactions.reduce((summary, invoice) => {
    const gross = Number(invoice.total || 0);
    summary.gross += gross;
    if (invoiceStatusKey(invoice.paymentStatus) === 'pending') {
      summary.pending += gross;
      summary.pendingCount += 1;
    }
    if (String(invoice.paymentMethod || '').toLowerCase() === 'cod') summary.codCount += 1;
    else summary.onlineCount += 1;
    return summary;
  }, { gross: 0, pending: 0, pendingCount: 0, codCount: 0, onlineCount: 0 });
  const transactionPageSize = 10;
  const transactionPageCount = Math.max(1, Math.ceil(visibleTransactions.length / transactionPageSize));
  const currentTransactionPage = Math.min(transactionPage, transactionPageCount);
  const paginatedTransactions = visibleTransactions.slice((currentTransactionPage - 1) * transactionPageSize, currentTransactionPage * transactionPageSize);
  const firstTransactionIndex = visibleTransactions.length ? ((currentTransactionPage - 1) * transactionPageSize) + 1 : 0;
  const lastTransactionIndex = Math.min(currentTransactionPage * transactionPageSize, visibleTransactions.length);
  const reportRangeInvalid = Boolean(fromDate && toDate && fromDate > toDate);
  const reportInvoices = allInvoices.filter((invoice) => {
    const parsedDate = new Date(invoice.date);
    const date = invoice.date && !Number.isNaN(parsedDate.getTime())
      ? dateInputValue(parsedDate)
      : '';
    const withinRange = !fromDate && !toDate
      ? true
      : Boolean(date) && (!fromDate || date >= fromDate) && (!toDate || date <= toDate);
    return !reportRangeInvalid && withinRange;
  }).sort((first, second) => new Date(second.date || 0).getTime() - new Date(first.date || 0).getTime());
  const report = reportInvoices.reduce((summary, invoice) => ({
    taxable: summary.taxable + Number(invoice.taxableValue || 0),
    cgst: summary.cgst + Number(invoice.cgst || 0),
    sgst: summary.sgst + Number(invoice.sgst || 0),
    igst: summary.igst + Number(invoice.igst || 0),
  }), { taxable: 0, cgst: 0, sgst: 0, igst: 0 });
  const reportTaxTotal = report.cgst + report.sgst + report.igst;
  const reportLocalTax = report.cgst + report.sgst;
  const reportTaxBreakdown = [
    { key: 'cgst', label: 'CGST', rate: '2.5%', value: report.cgst },
    { key: 'sgst', label: 'SGST', rate: '2.5%', value: report.sgst },
    { key: 'igst', label: 'IGST', rate: '5%', value: report.igst },
  ].map((tax) => ({ ...tax, share: reportTaxTotal ? (tax.value / reportTaxTotal) * 100 : 0 }));
  const reportSources = reportInvoices.reduce((summary, invoice) => {
    if (String(invoice.source || '').toLowerCase().includes('custom')) summary.custom += 1;
    else summary.website += 1;
    return summary;
  }, { website: 0, custom: 0 });
  const reportPageSize = 10;
  const reportPageCount = Math.max(1, Math.ceil(reportInvoices.length / reportPageSize));
  const currentReportPage = Math.min(reportPage, reportPageCount);
  const visibleReportInvoices = reportInvoices.slice((currentReportPage - 1) * reportPageSize, currentReportPage * reportPageSize);
  const firstReportIndex = reportInvoices.length ? ((currentReportPage - 1) * reportPageSize) + 1 : 0;
  const lastReportIndex = Math.min(currentReportPage * reportPageSize, reportInvoices.length);
  const reportCsvRows = [
    ['Report period', 'Invoice / order', 'Date', 'Customer', 'Supply', 'Source', 'Taxable value', 'CGST', 'SGST', 'IGST', 'Total tax'],
    ...reportInvoices.map((invoice) => [
      reportRangeLabel(fromDate, toDate),
      invoice.invoiceNumber || invoice.orderId || invoice.id,
      invoiceDateLabel(invoice.date),
      invoice.customerName || 'Customer',
      invoice.igst > 0 ? 'Interstate' : invoice.cgst + invoice.sgst > 0 ? 'Tamil Nadu' : invoice.state || 'Not recorded',
      String(invoice.source || '').toLowerCase().includes('custom') ? 'Custom bill' : 'Website order',
      invoice.taxableValue,
      invoice.cgst,
      invoice.sgst,
      invoice.igst,
      Number(invoice.cgst || 0) + Number(invoice.sgst || 0) + Number(invoice.igst || 0),
    ]),
    [reportRangeLabel(fromDate, toDate), 'PERIOD TOTAL', '', '', '', '', report.taxable, report.cgst, report.sgst, report.igst, reportTaxTotal],
  ];
  const reportPeriods = reportDatePresets();
  const selectedReportPeriod = reportPeriods.find((period) => period.from === fromDate && period.to === toDate)?.id || 'custom';
  const billingRecordsUnavailable = !billingRecordsLoaded || Boolean(billingRecordsError);

  const updateForm = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const handleCreateBill = async (event) => {
    event.preventDefault();
    if (savingBill) return;
    if (!form.customerName.trim() || !form.phone.trim() || !form.address.trim() || !form.city.trim() || !/^\d{6}$/.test(form.postalCode.trim()) || !form.state.trim() || !form.productName.trim() || !(Number(form.rate) > 0) || !(Number(form.quantity) > 0)) {
      toast.error('Complete the customer, delivery, product, quantity, and rate fields.');
      return;
    }
    const hsn = form.productType === 'cotton' ? settings.hsnCotton : form.productType === 'synthetic' ? settings.hsnSynthetic : settings.hsnSilk;
    setSavingBill(true);
    try {
      const result = await adminApi.createCustomOrder({
        customer: {
          fullName: form.customerName.trim(),
          phone: form.phone.trim(),
          addressLine1: form.address.trim(),
          city: form.city.trim(),
          state: form.state.trim(),
          postalCode: form.postalCode.trim(),
        },
        items: [{ productName: form.productName.trim(), hsnCode: hsn, quantity: Number(form.quantity), unitPrice: Number(form.rate) }],
        paymentMethod: form.paymentMethod,
        source: form.source,
      });
      const bill = invoiceFromApi(result.invoice);
      setBills((current) => [bill, ...current]);
      toast.success(`Invoice ${bill.invoiceNumber} saved.`);
      printWithTemplate(bill, 'label');
    } catch (error) {
      toast.error(error.response?.data?.message || 'The custom order could not be saved.');
    } finally {
      setSavingBill(false);
    }
  };
  const handleSaveSettings = async (event) => {
    event.preventDefault();
    if (Number(settings.localMin) > Number(settings.localMax) || Number(settings.interstateMin) > Number(settings.interstateMax)) {
      toast.error('Each delivery minimum must be less than or equal to its maximum.');
      return;
    }
    try {
      const saved = await adminApi.updateTaxSettings({
        storeName: settings.storeName,
        address: settings.address,
        state: settings.state,
        gstin: settings.gstin,
        invoicePrefix: settings.invoicePrefix,
        hsnCodes: { cotton: settings.hsnCotton, silk: settings.hsnSilk, synthetic: settings.hsnSynthetic },
        delivery: {
          localMin: Number(settings.localMin),
          localMax: Number(settings.localMax),
          interstateMin: Number(settings.interstateMin),
          interstateMax: Number(settings.interstateMax),
        },
      });
      setSettings(settingsForForm(saved));
      toast.success('Tax settings saved.');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Tax settings could not be saved.');
    }
  };
  const handleCreateCreditNote = async (invoice) => {
    if (!invoice.dbInvoiceId) {
      toast.error('A saved GST invoice is required before creating a credit note.');
      return;
    }
    setCreatingCreditInvoice(invoice.id);
    try {
      const note = await adminApi.createCreditNote(invoice.dbInvoiceId, { reason: 'Return / cancellation adjustment' });
      const creditNote = {
        id: note.creditNoteNumber,
        invoiceNumber: invoice.invoiceNumber,
        customerName: invoice.customerName,
        amount: note.totalAmount,
        taxableValue: note.taxableValue || 0,
        tax: note.cgstAmount + note.sgstAmount + note.igstAmount,
        cgst: note.cgstAmount || 0,
        sgst: note.sgstAmount || 0,
        igst: note.igstAmount || 0,
        date: note.createdAt?.slice(0, 10) || nowDate(),
        reason: note.reason,
        status: note.status || 'draft',
      };
      setCredits((current) => [creditNote, ...current]);
      toast.success(`Draft credit note created for ${invoice.invoiceNumber}.`);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Credit note could not be created.');
    } finally {
      setCreatingCreditInvoice('');
    }
  };

  const creditStatusCounts = {
    total: credits.length,
    draft: credits.filter((note) => String(note.status || 'draft').toLowerCase() === 'draft').length,
    issued: credits.filter((note) => String(note.status || '').toLowerCase() === 'issued').length,
    amount: credits.reduce((sum, note) => sum + Number(note.amount || 0), 0),
  };
  const visibleCreditNotes = [...credits]
    .filter((note) => {
      const searchText = `${note.id} ${note.invoiceNumber} ${note.customerName} ${note.reason}`.toLowerCase();
      const status = String(note.status || 'draft').toLowerCase();
      return (!creditQuery.trim() || searchText.includes(creditQuery.trim().toLowerCase()))
        && (creditStatusFilter === 'all' || status === creditStatusFilter);
    })
    .sort((first, second) => new Date(second.date || 0).getTime() - new Date(first.date || 0).getTime());
  const visibleCreditInvoices = [...bills]
    .filter((invoice) => `${invoice.invoiceNumber} ${invoice.customerName} ${invoice.phone} ${invoice.paymentStatus}`.toLowerCase().includes(creditInvoiceQuery.trim().toLowerCase()))
    .sort((first, second) => new Date(second.date || 0).getTime() - new Date(first.date || 0).getTime());
  const exportCreditNotes = () => {
    downloadCsv('nishree-credit-notes.csv', [
      ['Credit note', 'Invoice', 'Customer', 'Reason', 'Date', 'Status', 'Taxable value', 'CGST', 'SGST', 'IGST', 'Tax total', 'Credit total'],
      ...visibleCreditNotes.map((note) => [note.id, note.invoiceNumber, note.customerName, note.reason, note.date, note.status, note.taxableValue, note.cgst, note.sgst, note.igst, note.tax, note.amount]),
    ]);
    toast.success(`Exported ${visibleCreditNotes.length} credit notes.`);
  };
  const exportTransactions = () => {
    downloadCsv('nishree-billing-transactions.csv', [
      ['Invoice / order', 'Date', 'Customer', 'Source', 'Payment mode', 'Payment status', 'Amount received'],
      ...visibleTransactions.map((invoice) => [
        invoice.invoiceNumber || invoice.orderId || invoice.id,
        invoiceDateLabel(invoice.date),
        invoice.customerName,
        String(invoice.source || '').toLowerCase().includes('custom') ? 'Custom bill' : 'Website order',
        String(invoice.paymentMethod || '').toLowerCase() === 'cod' ? 'COD' : 'Online',
        invoiceStatusLabel(invoice.paymentStatus),
        invoice.total,
      ]),
    ]);
    toast.success(`Exported ${visibleTransactions.length} transaction records.`);
  };
  const hasTransactionFilters = Boolean(transactionSearch || transactionFrom || transactionTo || transactionStatus !== 'all' || transactionMode !== 'all');

  const header = <header className={`admin-page-heading${section === 'quick-bill' ? ' billing-quickbill-heading' : ''}`}><div><span className="eyebrow">{section === 'quick-bill' ? <><Sparkles size={13} aria-hidden="true" /> QUICK SALES DESK</> : section === 'invoices' ? 'BILLING · INVOICE REGISTER' : 'Orders · Billing · Compliance'}</span><h1>{paths.find(([key]) => key === section)?.[1] || 'Quick bill'}</h1><p>{section === 'quick-bill' ? 'Create a one-off saree order with a clear, live GST and delivery estimate.' : section === 'invoices' ? 'A clear record of tax invoices from website orders and custom saree sales.' : section === 'labels' ? 'Prepare clear, print-ready parcel labels from recent website and custom orders.' : 'GST-compliant saree billing and shipping tools for Tamil Nadu and pan-India orders.'}</p></div>{section === 'quick-bill' && <div className="quickbill-hero-note"><span><CircleCheck size={15} /> One item · one invoice</span><small>Review the amount before you create the bill.</small><Link to="/admin/billing/settings"><Settings2 size={13} /> Tax settings <ArrowRight size={13} /></Link></div>}</header>;
  const hasInvoiceFilters = Boolean(query || fromDate || toDate || statusFilter);
  const filters = <div className="billing-filters billing-invoice-filters">
    <label className="billing-search"><Search size={16} aria-hidden="true" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search invoice, customer, order…" aria-label="Search invoices" /></label>
    <label>From<input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} aria-label="Invoice date from" /></label>
    <label>To<input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} aria-label="Invoice date to" /></label>
    <label>Status<select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter invoices by payment status">
      <option value="">All statuses</option><option value="paid">Paid</option><option value="pending">Pending</option><option value="failed">Failed</option><option value="partially_refunded">Partially refunded</option><option value="refunded">Refunded</option>
    </select></label>
    {hasInvoiceFilters && <button className="billing-invoice-clear" type="button" onClick={() => { setQuery(''); setFromDate(''); setToDate(''); setStatusFilter(''); }}>Clear filters</button>}
  </div>;
  const invoiceTable = <div className="billing-invoice-results">
    {!billingRecordsLoaded ? <div className="billing-invoice-loading" role="status"><span className="billing-invoice-loading-mark"><FileText size={17} aria-hidden="true" /></span><div><strong>Loading invoices</strong><small>Gathering recent website and custom billing records.</small></div></div>
      : visibleInvoices.length ? <>
        <div className="billing-invoice-table-wrap">
          <table className="admin-table billing-invoice-table">
            <thead><tr><th>Invoice</th><th>Customer</th><th>Issued</th><th>Payment method</th><th>Total</th><th>Status</th><th><span className="billing-invoice-visually-hidden">Actions</span></th></tr></thead>
            <tbody>{visibleInvoices.map((invoice) => {
              const status = invoiceStatusKey(invoice.paymentStatus);
              return <tr key={invoice.id}>
                <td><div className="billing-invoice-identity"><span className="billing-invoice-file-icon"><FileText size={16} aria-hidden="true" /></span><div><strong>{invoice.invoiceNumber}</strong><small>{invoice.source || 'Website'}</small></div></div></td>
                <td><div className="billing-invoice-customer"><strong>{invoice.customerName || 'Customer'}</strong><small>{invoice.phone || 'Phone not provided'}</small></div></td>
                <td>{invoiceDateLabel(invoice.date)}</td>
                <td><span className="billing-invoice-method">{invoicePaymentLabel(invoice.paymentMethod)}</span></td>
                <td><strong className="billing-invoice-amount">{rupees(invoice.total)}</strong></td>
                <td><span className={`billing-invoice-status is-${status}`}>{invoiceStatusLabel(invoice.paymentStatus)}</span></td>
                <td><button className="admin-button-secondary billing-invoice-print" type="button" onClick={() => printWithTemplate(invoice, 'invoice')} aria-label={`Print invoice ${invoice.invoiceNumber}`}><Printer size={14} aria-hidden="true" /><span>Print</span></button></td>
              </tr>;
            })}</tbody>
          </table>
        </div>
        <div className="billing-invoice-cards">
          {visibleInvoices.map((invoice) => {
            const status = invoiceStatusKey(invoice.paymentStatus);
            return <article className="billing-invoice-card" key={invoice.id}>
              <div className="billing-invoice-card-head">
                <div className="billing-invoice-identity"><span className="billing-invoice-file-icon"><FileText size={16} aria-hidden="true" /></span><div><strong>{invoice.invoiceNumber}</strong><small>{invoice.source || 'Website'}</small></div></div>
                <span className={`billing-invoice-status is-${status}`}>{invoiceStatusLabel(invoice.paymentStatus)}</span>
              </div>
              <div className="billing-invoice-card-customer"><strong>{invoice.customerName || 'Customer'}</strong><span>{invoice.phone || 'Phone not provided'}</span></div>
              <div className="billing-invoice-card-meta"><span><CalendarDays size={13} aria-hidden="true" /> {invoiceDateLabel(invoice.date)}</span><span><WalletCards size={13} aria-hidden="true" /> {invoicePaymentLabel(invoice.paymentMethod)}</span></div>
              <div className="billing-invoice-card-footer"><div><small>Invoice total</small><strong>{rupees(invoice.total)}</strong></div><button className="admin-button-secondary billing-invoice-print" type="button" onClick={() => printWithTemplate(invoice, 'invoice')} aria-label={`Print invoice ${invoice.invoiceNumber}`}><Printer size={14} aria-hidden="true" /><span>Print invoice</span></button></div>
            </article>;
          })}
        </div>
      </> : <div className="billing-invoice-empty">
        <span><FileText size={21} aria-hidden="true" /></span>
        <strong>{allInvoices.length ? 'No invoices match these filters' : 'No invoices to show yet'}</strong>
        <p>{allInvoices.length ? 'Try another search or clear the selected filters.' : 'Website orders and saved custom bills will appear here when billing records are available.'}</p>
        {hasInvoiceFilters && <button className="admin-button-secondary" type="button" onClick={() => { setQuery(''); setFromDate(''); setToDate(''); setStatusFilter(''); }}>Clear filters</button>}
      </div>}
  </div>;
  const printRecordProducts = Number(printRecord?.productSubtotal || 0);
  const printRecordDiscount = Number(printRecord?.discount || 0);
  const printRecordShipping = Number(printRecord?.shipping || 0);
  const printRecordIncludedTax = Number(printRecord?.cgst || 0) + Number(printRecord?.sgst || 0) + Number(printRecord?.igst || 0);
  const printRecordCurrentPricing = Boolean(printRecord) && Math.abs(Number(printRecord.total || 0) - (Math.max(0, printRecordProducts - printRecordDiscount) + printRecordShipping)) < 0.02;
  const printTaxComponents = [
    { label: 'CGST', amount: Math.max(0, Number(printRecord?.cgst || 0)) },
    { label: 'SGST', amount: Math.max(0, Number(printRecord?.sgst || 0)) },
    { label: 'IGST', amount: Math.max(0, Number(printRecord?.igst || 0)) },
  ];
  const maxPrintTax = Math.max(...printTaxComponents.map((item) => item.amount));
  const labelPaymentStatus = String(printRecord?.paymentStatus || '').toLowerCase();
  const labelPaid = ['paid', 'captured', 'success', 'successful'].includes(labelPaymentStatus);
  const labelIsCod = String(printRecord?.paymentMethod || '').toLowerCase() === 'cod';
  const printable = printRecord && <div className={`billing-print-sheet${printRecord.printType === 'label' ? ` is-label ${labelLayout}` : ''}${['transactions', 'report'].includes(printRecord.printType) ? ' is-transaction-report' : ''}${printRecord.printType === 'report' ? ' is-gst-report' : ''}`}>
    {printRecord.printType === 'report' ? <>
      <PrintableBrandHeader storeName={settings.storeName} address={settings.businessAddress || settings.address} gstin={settings.gstin} supportEmail={settings.supportEmail} supportPhone={settings.supportPhone} />
      <div className="billing-print-title"><h2>GST SUMMARY</h2><span>{printRecord.range}</span></div>
      <div className="billing-print-metrics"><span>Invoices in range<strong>{printRecord.count}</strong></span><span>Taxable value<strong>{rupees(printRecord.taxable)}</strong></span><span>CGST · 2.5%<strong>{rupees(printRecord.cgst)}</strong></span><span>SGST · 2.5%<strong>{rupees(printRecord.sgst)}</strong></span><span>IGST · 5%<strong>{rupees(printRecord.igst)}</strong></span><span>Total tax collected<strong>{rupees(printRecord.cgst + printRecord.sgst + printRecord.igst)}</strong></span></div>
      {maxPrintTax > 0 && <div className="billing-print-chart" role="img" aria-label="Comparison of recorded CGST, SGST, and IGST totals">
        {printTaxComponents.map((item) => <div className="billing-print-chart-row" key={item.label}>
          <span><strong>{item.label}</strong><strong>{rupees(item.amount)}</strong></span>
          <div className="billing-print-chart-track"><i className="billing-print-chart-bar" style={{ width: `${(item.amount / maxPrintTax) * 100}%` }} /></div>
        </div>)}
      </div>}
      <table className="billing-report-print-table"><thead><tr><th>Invoice / order</th><th>Date</th><th>Customer</th><th>Supply</th><th>Taxable</th><th>CGST</th><th>SGST</th><th>IGST</th><th>Total tax</th></tr></thead><tbody>{(printRecord.invoices || []).map((invoice) => <tr key={invoice.id}><td>{invoice.invoiceNumber || invoice.orderId || invoice.id}</td><td>{invoiceDateLabel(invoice.date)}</td><td>{invoice.customerName || 'Customer'}</td><td>{invoice.igst > 0 ? 'Interstate' : invoice.cgst + invoice.sgst > 0 ? 'Tamil Nadu' : invoice.state || 'Not recorded'}</td><td>{rupees(invoice.taxableValue)}</td><td>{rupees(invoice.cgst)}</td><td>{rupees(invoice.sgst)}</td><td>{rupees(invoice.igst)}</td><td>{rupees(Number(invoice.cgst || 0) + Number(invoice.sgst || 0) + Number(invoice.igst || 0))}</td></tr>)}</tbody><tfoot><tr><th colSpan="4">Period totals</th><th>{rupees(printRecord.taxable)}</th><th>{rupees(printRecord.cgst)}</th><th>{rupees(printRecord.sgst)}</th><th>{rupees(printRecord.igst)}</th><th>{rupees(printRecord.cgst + printRecord.sgst + printRecord.igst)}</th></tr></tfoot></table>
    </> : printRecord.printType === 'transactions' ? <>
      <PrintableBrandHeader storeName={settings.storeName} address={settings.businessAddress || settings.address} supportEmail={settings.supportEmail} supportPhone={settings.supportPhone} />
      <div className="billing-print-title"><h2>PAYMENT ACTIVITY</h2><span>{printRecord.range}</span></div>
      <table className="billing-transactions-table"><thead><tr><th>Invoice / order</th><th>Customer</th><th>Payment</th><th>Amount received</th><th>Status</th></tr></thead><tbody>{printRecord.records.map((item) => <tr key={item.id}><td>{item.invoiceNumber}</td><td>{item.customerName}</td><td>{item.paymentMethod === 'cod' ? 'COD' : 'Online'}</td><td>{rupees(item.total)}</td><td>{item.paymentStatus || 'pending'}</td></tr>)}</tbody></table>
    </> : printRecord.printType === 'credit-note' ? <>
      <PrintableBrandHeader storeName={settings.storeName} address={settings.businessAddress || settings.address} gstin={settings.gstin} supportEmail={settings.supportEmail} supportPhone={settings.supportPhone} />
      <div className="billing-print-title"><h2>DRAFT CREDIT NOTE</h2></div>
      <p><strong>Credit note no.</strong> {printRecord.id} <span className="print-inline-divider">·</span> <strong>Date</strong> {printRecord.date || nowDate()}</p>
      <div className="invoice-to"><strong>Original invoice: {printRecord.invoiceNumber}</strong><span>Customer: {printRecord.customerName || 'Customer'}</span><span>Reason: {printRecord.reason || 'Return / cancellation adjustment'}</span></div>
      <div className="invoice-totals"><span>CGST adjustment</span><strong>{rupees(printRecord.cgst)}</strong><span>SGST adjustment</span><strong>{rupees(printRecord.sgst)}</strong><span>IGST adjustment</span><strong>{rupees(printRecord.igst)}</strong><span>Total tax adjustment</span><strong>{rupees(printRecord.tax)}</strong><b>Credit total</b><b>{rupees(printRecord.amount)}</b></div>
      <p className="invoice-signatory">Draft for review · Authorized signatory for {settings.storeName}</p>
    </> : printRecord.printType === 'label' ? <>
      <PrintableBrandHeader storeName={settings.storeName} address={settings.businessAddress || settings.address} supportEmail={settings.supportEmail} supportPhone={settings.supportPhone} compact />
      <div className="label-from"><small>FROM</small><strong>{settings.storeName}</strong><span>{settings.businessAddress || settings.address}</span></div>
      <div className="label-to"><small>SHIP TO</small><strong>{printRecord.customerName}</strong><span>{printRecord.phone || 'Phone number not provided'}</span><span>{labelAddressLine(printRecord.address) || 'Delivery address not provided'}</span></div>
      <div className="label-meta"><small>ORDER / INVOICE</small><strong>{printRecord.invoiceNumber}</strong><b>{labelIsCod ? (labelPaid ? 'COD · COLLECTED' : `COD · COLLECT ${rupees(printRecord.total)}`) : labelPaid ? 'PREPAID' : `PAYMENT ${labelPaymentStatus ? labelPaymentStatus.toUpperCase() : 'UNCONFIRMED'}`}</b><span>{printRecord.carrier ? `Courier: ${printRecord.carrier}` : 'Courier not assigned'}</span><span>{printRecord.trackingNumber ? `Tracking: ${printRecord.trackingNumber}` : 'Tracking not assigned'}</span></div>
    </> : <>
      <PrintableBrandHeader storeName={settings.storeName} address={settings.businessAddress || settings.address} gstin={settings.gstin} supportEmail={settings.supportEmail} supportPhone={settings.supportPhone} />
      <div className="billing-print-title"><h2>ORDER BILLING SUMMARY</h2><span>Product prices include GST</span></div>
      <p><strong>{printRecord.invoiceNumber}</strong><span className="print-inline-divider">·</span>{printRecord.date ? new Date(printRecord.date).toLocaleDateString('en-IN') : nowDate()}</p>
      <div className="invoice-to"><strong>Bill to: {printRecord.customerName}</strong><span>{printRecord.phone}</span><span>{printRecord.address?.addressLine1}, {printRecord.address?.city} {printRecord.address?.postalCode}</span><span>{printRecord.state} · Place of supply</span></div>
      <table className="billing-invoice-items"><thead><tr><th>Product / HSN</th><th>Qty</th><th>Unit price · GST incl.</th><th>Amount</th></tr></thead><tbody>{printRecord.items?.map((item, index) => <tr key={`${item.name}-${index}`}><td>{item.name}<small>HSN {item.hsn || '—'}</small></td><td>{item.quantity}</td><td>{rupees(item.rate)}</td><td>{rupees(item.lineTotal ?? item.rate * item.quantity)}</td></tr>)}</tbody></table>
      <div className="invoice-totals"><span>{printRecordCurrentPricing ? 'Products · GST included' : 'Products'}</span><strong>{rupees(printRecordProducts)}</strong>{printRecordDiscount > 0 && <><span>Discount</span><strong>−{rupees(printRecordDiscount)}</strong></>}<span>Delivery charge</span><strong>{rupees(printRecordShipping)}</strong>{printRecordCurrentPricing && printRecordIncludedTax > 0 && <p className="print-document-tax-note">GST included in product prices: {rupees(printRecordIncludedTax)}. It is not added again.</p>}<b>{printRecordCurrentPricing ? 'Final payable amount' : 'Amount paid / recorded'}</b><b>{rupees(printRecord.total)}</b></div>
      {!printRecordCurrentPricing && <p className="print-document-legacy-note">This document reflects the recorded amount for this order.</p>}
      <p className="print-document-legal-note">This billing summary is not a statutory GST tax invoice.</p>
      <p className="invoice-signatory">Payment: {String(printRecord.paymentMethod || '').toUpperCase()} · For {settings.storeName}</p>
    </>}
    <PrintableBrandFooter storeName={settings.storeName} note={`Printed ${new Date().toLocaleDateString('en-IN')}`} supportEmail={settings.supportEmail} supportPhone={settings.supportPhone} />
  </div>;

  return <div className={`admin-page billing-workspace${section === 'credit-notes' ? ' is-credit-notes' : section === 'transactions' ? ' is-transactions' : ''}`}>
    {header}
    {billingError && <p className="admin-inline-error" role="alert">{billingError}</p>}
    <nav className={`billing-tabs${section === 'credit-notes' ? ' credit-notes-tabs' : section === 'transactions' ? ' transactions-tabs' : ''}`} aria-label="Billing pages">{paths.map(([key, label]) => <Link key={key} className={section === key ? 'is-active' : ''} to={`/admin/billing/${key}`}>{label}</Link>)}</nav>
    {printRecord && ['invoice', 'label'].includes(printRecord.printType) && <div className="billing-print-actions"><label>Label size<select value={labelLayout} onChange={(event) => setLabelLayout(event.target.value)}><option value="thermal-4x6">4 × 6 inch thermal</option><option value="thermal-100x150">100 × 150 mm thermal</option><option value="a4">A4</option></select></label><button className="admin-button-secondary" type="button" onClick={() => printWithTemplate(printRecord, 'invoice')}><Printer size={14} /> Print invoice</button><button className="admin-button-primary" type="button" onClick={() => printWithTemplate(printRecord, 'label')}><Truck size={14} /> Print label</button></div>}
    {section === 'quick-bill' && <form className="admin-panel billing-form billing-quickbill-form" onSubmit={handleCreateBill}>
      <div className="quickbill-form-heading">
        <div>
          <span className="quickbill-kicker"><ShoppingBag size={14} aria-hidden="true" /> CUSTOM ORDER</span>
          <h2>Build a customer bill</h2>
          <p>Enter the delivery and saree details. Your tax and fees update as you go.</p>
        </div>
        <span className="quickbill-single-item"><PackageCheck size={14} aria-hidden="true" /> Single line item</span>
      </div>

      <div className="quickbill-layout">
        <div className="quickbill-form-sections">
          <section className="quickbill-section" aria-labelledby="quickbill-customer-title">
            <div className="quickbill-section-heading">
              <span>01</span>
              <div><h3 id="quickbill-customer-title"><UserRound size={16} aria-hidden="true" /> Customer &amp; delivery</h3><p>Capture the details needed for the invoice and shipping label.</p></div>
            </div>
            <div className="quickbill-field-grid">
              <label className="quickbill-field">Customer name<input required maxLength={100} value={form.customerName} onChange={(event) => updateForm('customerName', event.target.value)} placeholder="Full name" /></label>
              <label className="quickbill-field">Phone number<input required type="tel" maxLength={20} value={form.phone} onChange={(event) => updateForm('phone', event.target.value)} placeholder="Customer contact number" /></label>
              <label className="quickbill-field quickbill-field-wide">Street address<input required maxLength={200} value={form.address} onChange={(event) => updateForm('address', event.target.value)} placeholder="House number, street, area" /></label>
              <label className="quickbill-field">City<input required maxLength={100} value={form.city} onChange={(event) => updateForm('city', event.target.value)} placeholder="City or town" /></label>
              <label className="quickbill-field">Pincode<input required type="text" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={form.postalCode} onChange={(event) => updateForm('postalCode', event.target.value)} placeholder="6-digit pincode" /></label>
              <label className="quickbill-field">State<input required maxLength={80} value={form.state} onChange={(event) => updateForm('state', event.target.value)} placeholder="State" /></label>
              <label className="quickbill-field">Order source<select value={form.source} onChange={(event) => updateForm('source', event.target.value)}><option value="whatsapp">WhatsApp</option><option value="instagram">Instagram</option><option value="phone">Phone</option><option value="other">Other</option></select></label>
            </div>
          </section>

          <section className="quickbill-section" aria-labelledby="quickbill-order-title">
            <div className="quickbill-section-heading">
              <span>02</span>
              <div><h3 id="quickbill-order-title"><ShoppingBag size={16} aria-hidden="true" /> Saree &amp; payment</h3><p>One product line per custom bill, with HSN pulled from your tax settings.</p></div>
            </div>
            <div className="quickbill-field-grid">
              <label className="quickbill-field quickbill-field-wide">Product name<input required maxLength={150} value={form.productName} onChange={(event) => updateForm('productName', event.target.value)} placeholder="Saree or product name" /></label>
              <label className="quickbill-field">Saree category / HSN<select value={form.productType} onChange={(event) => updateForm('productType', event.target.value)}><option value="cotton">Cotton · {settings.hsnCotton}</option><option value="silk">Silk / Pattu · {settings.hsnSilk}</option><option value="synthetic">Synthetic / Georgette · {settings.hsnSynthetic}</option></select><small>HSN code is applied from tax settings.</small></label>
              <label className="quickbill-field">Quantity<input required type="number" min="1" max="20" step="1" value={form.quantity} onChange={(event) => updateForm('quantity', event.target.value)} /></label>
              <label className="quickbill-field">Selling price per saree · GST included<span className="quickbill-input-unit"><input required type="number" min="1" max="10000000" step="0.01" value={form.rate} onChange={(event) => updateForm('rate', event.target.value)} placeholder="0.00" /><span>INR</span></span><small>This is the final product price; GST is not added again.</small></label>
              <label className="quickbill-field">Payment method<select value={form.paymentMethod} onChange={(event) => updateForm('paymentMethod', event.target.value)}><option value="cod">Cash on delivery</option><option value="phonepe">Prepaid online</option></select><small>No payment method surcharge is added.</small></label>
            </div>
          </section>
        </div>

        <aside className="quickbill-summary-card" aria-label="Live bill estimate">
          <div className="quickbill-summary-heading">
            <span className="quickbill-summary-icon"><Calculator size={17} aria-hidden="true" /></span>
            <div><span>LIVE ESTIMATE</span><strong>Amount summary</strong></div>
          </div>
          <div className="quickbill-item-preview">
            <span className="quickbill-item-icon"><ShoppingBag size={16} aria-hidden="true" /></span>
            <div><strong>{form.productName.trim() || 'Your saree item'}</strong><small>{form.quantity || 0} × {rupees(Number(form.rate) || 0)} · {form.productType === 'cotton' ? settings.hsnCotton : form.productType === 'synthetic' ? settings.hsnSynthetic : settings.hsnSilk}</small></div>
          </div>
          <div className="quickbill-summary-details">
            <div><span>Product total · GST included</span><strong>{rupees(amount)}</strong></div>
            {quote.local ? <>
              <div><span>GST included · CGST + SGST</span><strong>{rupees(quote.includedGst)}</strong></div>
            </> : <div><span>GST included · IGST</span><strong>{rupees(quote.includedGst)}</strong></div>}
            <div><span>Delivery charge · estimated midpoint</span><strong>{rupees(quote.shipping)}</strong></div>
          </div>
          <div className="quickbill-total">
            <span>{amount > 0 ? 'Estimated amount due' : 'Amount due'}</span>
            <strong>{amount > 0 ? rupees(quote.total) : 'Add item rate'}</strong>
          </div>
          <div className="quickbill-tax-context">
            <MapPin size={14} aria-hidden="true" />
            <span>{quote.local ? 'Tamil Nadu · CGST + SGST' : 'Interstate · IGST'}<small>Tax based on the delivery state</small></span>
          </div>
          <div className="quickbill-summary-footer">
            <p>Delivery and COD charges use the midpoint of the ranges configured for your store.</p>
            <Link to="/admin/billing/settings"><Settings2 size={13} /> Review tax settings <ArrowRight size={13} /></Link>
          </div>
          <div className="quickbill-submit">
            <p>Creating this bill saves the custom order, GST invoice, and shipping-label record, then opens label printing.</p>
            <button className="admin-button-primary" type="submit" disabled={savingBill}>
              <Save size={15} /> {savingBill ? 'Creating bill…' : 'Create bill & print label'} {!savingBill && <ArrowRight size={15} />}
            </button>
          </div>
        </aside>
      </div>
    </form>}
    {section === 'invoices' && <div className="billing-invoices">
      <section className="billing-invoice-hero">
        <div className="billing-invoice-hero-copy">
          <span><FileText size={14} aria-hidden="true" /> INVOICE REGISTER</span>
          <h2>Every sale, accounted for.</h2>
          <p>Keep website orders and custom saree bills easy to find, review, and print.</p>
        </div>
        <div className="billing-invoice-hero-actions">
          <Link className="billing-invoice-primary-link" to="/admin/billing/quick-bill"><span>Create quick bill</span><ArrowRight size={15} aria-hidden="true" /></Link>
          <Link className="billing-invoice-settings-link" to="/admin/billing/settings"><Settings2 size={14} aria-hidden="true" /><span>Tax settings</span></Link>
        </div>
      </section>

      <div className="billing-invoice-metrics" aria-label="Invoice summary">
        <article>
          <span className="billing-invoice-metric-icon"><FileText size={17} aria-hidden="true" /></span>
          <div><small>Invoices</small><strong>{billingRecordsLoaded ? invoiceSummary.count.toLocaleString('en-IN') : '—'}</strong><span>Website & custom orders</span></div>
        </article>
        <article>
          <span className="billing-invoice-metric-icon is-value"><WalletCards size={17} aria-hidden="true" /></span>
          <div><small>Total invoiced</small><strong>{billingRecordsLoaded ? rupees(invoiceSummary.billed) : '—'}</strong><span>Gross value recorded</span></div>
        </article>
        <article>
          <span className="billing-invoice-metric-icon is-paid"><CircleCheck size={17} aria-hidden="true" /></span>
          <div><small>Paid invoices</small><strong>{billingRecordsLoaded ? invoiceSummary.paidCount.toLocaleString('en-IN') : '—'}</strong><span>Payment confirmed</span></div>
        </article>
        <article>
          <span className="billing-invoice-metric-icon is-pending"><Clock3 size={17} aria-hidden="true" /></span>
          <div><small>Awaiting payment</small><strong>{billingRecordsLoaded ? invoiceSummary.pendingCount.toLocaleString('en-IN') : '—'}</strong><span>{billingRecordsLoaded ? `${rupees(invoiceSummary.pendingTotal)} outstanding` : 'Payment pending'}</span></div>
        </article>
      </div>

      <section className="admin-panel billing-invoice-board">
        <div className="billing-invoice-board-heading">
          <div><h2>All invoices</h2><p>Search your register, narrow the date range, or print an invoice.</p></div>
          <button className="admin-button-secondary" type="button" disabled={!billingRecordsLoaded || !visibleInvoices.length} onClick={() => downloadCsv('nishree-invoices.csv', [
            ['Invoice', 'Customer', 'Date', 'Source', 'Payment method', 'Payment status', 'Taxable value', 'CGST', 'SGST', 'IGST', 'Total'],
            ...visibleInvoices.map((item) => [item.invoiceNumber, item.customerName, item.date, item.source, invoicePaymentLabel(item.paymentMethod), invoiceStatusLabel(item.paymentStatus), item.taxableValue, item.cgst, item.sgst, item.igst, item.total]),
          ])}><ArrowDownToLine size={14} aria-hidden="true" /> Export CSV</button>
        </div>
        {billingRecordsError && <p className="billing-invoice-error" role="alert">{billingRecordsError} Any records already loaded are still shown.</p>}
        {filters}
        <div className="billing-invoice-results-meta" aria-live="polite">
          <span>{billingRecordsLoaded ? <>Showing <strong>{visibleInvoices.length.toLocaleString('en-IN')}</strong> of <strong>{allInvoices.length.toLocaleString('en-IN')}</strong> invoices</> : 'Loading invoice records'}</span>
          <span><CalendarDays size={14} aria-hidden="true" /> Newest first</span>
        </div>
        {invoiceTable}
      </section>
    </div>}
    {section === 'labels' && <section className="admin-panel billing-labels">
      <div className="billing-label-intro">
        <div>
          <span className="billing-label-kicker"><Truck size={14} aria-hidden="true" /> FULFILMENT DESK</span>
          <h2>Labels, ready to go.</h2>
          <p>Find an order, check its delivery details, and print a clean parcel label in the right format.</p>
        </div>
        <div className="billing-label-intro-actions">
          <label className="billing-label-format">
            <span>Label format</span>
            <select value={labelLayout} onChange={(event) => setLabelLayout(event.target.value)} aria-label="Choose shipping label format">
              <option value="thermal-4x6">4 × 6 in · Thermal</option>
              <option value="thermal-100x150">100 × 150 mm · Thermal</option>
              <option value="a4">A4 · Full page</option>
            </select>
          </label>
          <Link className="admin-button-secondary billing-label-shipping-link" to="/admin/shipping"><Truck size={14} aria-hidden="true" /> Manage shipments</Link>
        </div>
      </div>

      <div className="billing-label-metrics" aria-label="Shipping label summary">
        <article>
          <span className="billing-label-metric-icon"><PackageCheck size={17} aria-hidden="true" /></span>
          <div><small>Orders in workspace</small><strong>{labelSummary.total.toLocaleString('en-IN')}</strong><span>From recent billing records</span></div>
        </article>
        <article>
          <span className="billing-label-metric-icon is-cod"><WalletCards size={17} aria-hidden="true" /></span>
          <div><small>Cash to collect</small><strong>{rupees(labelSummary.codTotal)}</strong><span>{labelSummary.codCount} COD {labelSummary.codCount === 1 ? 'order' : 'orders'}</span></div>
        </article>
        <article>
          <span className="billing-label-metric-icon is-online"><CircleCheck size={17} aria-hidden="true" /></span>
          <div><small>Prepaid orders</small><strong>{labelSummary.onlineCount.toLocaleString('en-IN')}</strong><span>Ready for carrier handoff</span></div>
        </article>
        <article>
          <span className={`billing-label-metric-icon${labelSummary.needsReview ? ' is-warning' : ' is-online'}`}>{labelSummary.needsReview ? <CircleAlert size={17} aria-hidden="true" /> : <MapPin size={17} aria-hidden="true" />}</span>
          <div><small>Address checks</small><strong>{labelSummary.needsReview.toLocaleString('en-IN')}</strong><span>{labelSummary.needsReview ? 'Need delivery details' : 'All key details present'}</span></div>
        </article>
      </div>

      <div className="billing-label-board">
        <div className="billing-label-board-heading">
          <div><h3>Order labels</h3><p>Search recent orders and print a label without changing shipment status.</p></div>
          <button
            className="admin-button-secondary"
            type="button"
            disabled={!matchingLabels.length}
            onClick={() => downloadCsv('nishree-shipping-labels.csv', [
              ['Order / invoice', 'Customer', 'Phone', 'Delivery address', 'Payment method', 'Amount', 'Order date'],
              ...matchingLabels.map((invoice) => [
                invoice.invoiceNumber,
                invoice.customerName,
                invoice.phone,
                labelAddressLine(invoice.address),
                invoice.paymentMethod === 'cod' ? 'COD' : 'Prepaid',
                invoice.total,
                invoice.date,
              ]),
            ])}
          ><ArrowDownToLine size={14} aria-hidden="true" /> Export list</button>
        </div>

        <div className="billing-label-toolbar">
          <label className="billing-label-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={labelQuery}
              onChange={(event) => { setLabelQuery(event.target.value); setLabelPage(1); }}
              placeholder="Search order, recipient, phone, or postcode"
              aria-label="Search shipping labels"
            />
          </label>
          <label className="billing-label-payment-filter">
            <span>Payment</span>
            <select value={labelPaymentFilter} onChange={(event) => { setLabelPaymentFilter(event.target.value); setLabelPage(1); }}>
              <option value="all">All orders</option>
              <option value="cod">Cash on delivery</option>
              <option value="prepaid">Prepaid</option>
            </select>
          </label>
        </div>

        {billingRecordsError && <p className="billing-label-load-error" role="alert">{billingRecordsError} Any records already loaded are still shown.</p>}
        {!billingRecordsLoaded ? <div className="billing-label-skeletons" role="status" aria-label="Loading shipping labels">
          {Array.from({ length: 4 }, (_, index) => <div className="billing-label-skeleton" key={index}><span /><span /><span /></div>)}
        </div> : paginatedLabels.length ? <>
          <div className="billing-label-results-meta"><span>Showing <strong>{firstLabelIndex}–{lastLabelIndex}</strong> of <strong>{matchingLabels.length}</strong> matching orders</span><span><CalendarDays size={14} aria-hidden="true" /> Most recent first</span></div>
          <div className="billing-label-grid">
            {paginatedLabels.map((invoice) => {
              const isCod = String(invoice.paymentMethod || '').toLowerCase() === 'cod';
              const needsReview = labelAddressNeedsReview(invoice);
              const orderDate = invoice.date && !Number.isNaN(new Date(invoice.date).getTime())
                ? new Date(invoice.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
                : 'Date unavailable';
              return <article className="billing-label-card" key={invoice.id}>
                <div className="billing-label-card-top">
                  <div className="billing-label-order">
                    <span className="billing-label-order-icon"><PackageCheck size={17} aria-hidden="true" /></span>
                    <div><small>{invoice.source || 'Website order'}</small><strong>{invoice.invoiceNumber}</strong></div>
                  </div>
                  <span className={`billing-label-payment${isCod ? ' is-cod' : ' is-prepaid'}`}>{isCod ? 'Cash on delivery' : 'Prepaid'}</span>
                </div>
                <div className="billing-label-recipient">
                  <span className="billing-label-section-caption"><MapPin size={13} aria-hidden="true" /> SHIP TO</span>
                  <strong>{invoice.customerName || 'Customer name unavailable'}</strong>
                  <span>{invoice.phone || 'Phone number not provided'}</span>
                  <address>{labelAddressLine(invoice.address) || 'Delivery address not provided'}</address>
                  {needsReview && <span className="billing-label-address-warning"><CircleAlert size={13} aria-hidden="true" /> Check address details before dispatch</span>}
                </div>
                <div className="billing-label-card-footer">
                  <div><small>{orderDate}</small><strong>{isCod ? `Collect ${rupees(invoice.total)}` : rupees(invoice.total)}</strong></div>
                  <button className="admin-button-primary" type="button" onClick={() => printWithTemplate(invoice, 'label')}><Printer size={15} aria-hidden="true" /> Print label</button>
                </div>
              </article>;
            })}
          </div>
          {labelPageCount > 1 && <nav className="billing-label-pagination" aria-label="Shipping label pages">
            <span>{firstLabelIndex}–{lastLabelIndex} of {matchingLabels.length}</span>
            <div>
              <button type="button" aria-label="Previous label page" disabled={currentLabelPage <= 1} onClick={() => setLabelPage((page) => Math.max(1, page - 1))}><ChevronLeft size={17} aria-hidden="true" /> Previous</button>
              <span>Page {currentLabelPage} of {labelPageCount}</span>
              <button type="button" aria-label="Next label page" disabled={currentLabelPage >= labelPageCount} onClick={() => setLabelPage((page) => Math.min(labelPageCount, page + 1))}>Next <ChevronRight size={17} aria-hidden="true" /></button>
            </div>
          </nav>}
        </> : <div className="billing-label-empty">
          <span><Search size={21} aria-hidden="true" /></span>
          <h3>{allInvoices.length ? 'No orders match those filters' : 'No orders to label yet'}</h3>
          <p>{allInvoices.length ? 'Try another search or payment filter.' : 'Orders and saved custom bills will appear here once billing records are available.'}</p>
          {allInvoices.length > 0
            ? <button className="admin-button-secondary" type="button" onClick={() => { setLabelQuery(''); setLabelPaymentFilter('all'); setLabelPage(1); }}>Clear filters</button>
            : <Link className="admin-button-secondary" to="/admin/orders">View orders</Link>}
        </div>}
      </div>
    </section>}
    {section === 'reports' && <div className="billing-report-page">
      <section className="billing-report-hero">
        <div className="billing-report-hero-copy">
          <span><Calculator size={14} aria-hidden="true" /> GSTR-1 · TAX OVERVIEW</span>
          <h2>Tax, clearly accounted for.</h2>
          <p>Review recorded GST across website orders and custom saree sales for a period you choose.</p>
        </div>
        <div className="billing-report-hero-meta">
          <span>REPORTING PERIOD</span>
          <strong>{reportRangeLabel(fromDate, toDate)}</strong>
          <small>{billingRecordsLoaded ? `${reportInvoices.length.toLocaleString('en-IN')} billing records` : 'Loading records…'}</small>
        </div>
        <div className="billing-report-actions">
          <button className="billing-report-action-secondary" type="button" disabled={billingRecordsUnavailable || reportRangeInvalid} onClick={() => printWithTemplate({ printType: 'report', range: reportRangeLabel(fromDate, toDate), count: reportInvoices.length, invoices: reportInvoices, ...report }, 'report')}><Printer size={14} aria-hidden="true" /> Print report</button>
          <button className="billing-report-action-primary" type="button" disabled={billingRecordsUnavailable || reportRangeInvalid} onClick={() => downloadCsv('nishree-gstr1-report.csv', reportCsvRows)}><ArrowDownToLine size={14} aria-hidden="true" /> Export CSV</button>
        </div>
      </section>

      <section className="admin-panel billing-report-period-panel" aria-label="Report date range">
        <div className="billing-report-period-heading">
          <div><span>REPORT PERIOD</span><strong>{reportPeriods.find((period) => period.id === selectedReportPeriod)?.label || 'Custom range'}</strong></div>
          <small>{fromDate || toDate ? reportRangeLabel(fromDate, toDate) : 'Choose a period or set exact dates.'}</small>
        </div>
        <div className="billing-report-presets" role="group" aria-label="Quick date ranges">
          {reportPeriods.map((period) => <button
            className={selectedReportPeriod === period.id ? 'is-active' : ''}
            type="button"
            key={period.id}
            aria-pressed={selectedReportPeriod === period.id}
            onClick={() => { setFromDate(period.from); setToDate(period.to); setReportPage(1); }}
          >{period.label}</button>)}
        </div>
        <div className="billing-report-date-fields">
          <label>From<input type="date" value={fromDate} onChange={(event) => { setFromDate(event.target.value); setReportPage(1); }} aria-label="Report start date" /></label>
          <span aria-hidden="true">to</span>
          <label>To<input type="date" value={toDate} onChange={(event) => { setToDate(event.target.value); setReportPage(1); }} aria-label="Report end date" /></label>
        </div>
      </section>

      {billingRecordsError ? <div className="billing-report-message is-error" role="alert"><CircleAlert size={18} aria-hidden="true" /><div><strong>Report data could not be fully loaded</strong><p>{billingRecordsError} Totals and export are paused until the records are available.</p></div></div>
              : !billingRecordsLoaded ? <div className="billing-report-message" role="status"><FileText size={18} aria-hidden="true" /><div><strong>Preparing your tax summary</strong><p>Loading all website orders and saved custom invoices.</p></div></div>
          : reportRangeInvalid ? <div className="billing-report-message is-error" role="alert"><CircleAlert size={18} aria-hidden="true" /><div><strong>Check the report dates</strong><p>The start date must be on or before the end date.</p></div></div>
            : <>
              <div className="billing-report-metrics" aria-label="Tax summary">
                <article><span className="billing-report-metric-icon"><FileText size={17} aria-hidden="true" /></span><div><small>Taxable value</small><strong>{rupees(report.taxable)}</strong><span>Across {reportInvoices.length.toLocaleString('en-IN')} records</span></div></article>
                <article><span className="billing-report-metric-icon is-local"><MapPin size={17} aria-hidden="true" /></span><div><small>Local GST · CGST + SGST</small><strong>{rupees(reportLocalTax)}</strong><span>Within Tamil Nadu</span></div></article>
                <article><span className="billing-report-metric-icon is-interstate"><Truck size={17} aria-hidden="true" /></span><div><small>Interstate GST · IGST</small><strong>{rupees(report.igst)}</strong><span>Outside Tamil Nadu</span></div></article>
                <article><span className="billing-report-metric-icon is-total"><WalletCards size={17} aria-hidden="true" /></span><div><small>Total tax collected</small><strong>{rupees(reportTaxTotal)}</strong><span>Recorded GST for this period</span></div></article>
              </div>

              <div className="billing-report-details">
                <section className="admin-panel billing-report-breakdown" aria-labelledby="billing-report-breakdown-title">
                  <div className="billing-report-section-heading"><div><span>TAX COMPOSITION</span><h3 id="billing-report-breakdown-title">Tax breakdown</h3></div><strong>{rupees(reportTaxTotal)}</strong></div>
                  <div className="billing-report-stack" role="img" aria-label={`Tax composition: CGST ${rupees(report.cgst)}, SGST ${rupees(report.sgst)}, IGST ${rupees(report.igst)}`}>
                    {reportTaxBreakdown.map((tax) => <span className={`is-${tax.key}`} key={tax.key} style={{ width: `${tax.share}%` }} />)}
                  </div>
                  <div className="billing-report-tax-list">
                    {reportTaxBreakdown.map((tax) => <div className="billing-report-tax-row" key={tax.key}>
                      <span className={`billing-report-tax-dot is-${tax.key}`} aria-hidden="true" />
                      <div><strong>{tax.label}</strong><small>{tax.key === 'igst' ? 'Interstate supply' : 'Tamil Nadu supply'} · {tax.rate}</small></div>
                      <span className="billing-report-tax-share">{tax.share.toFixed(1)}%</span>
                      <strong className="billing-report-tax-amount">{rupees(tax.value)}</strong>
                    </div>)}
                  </div>
                  <p className="billing-report-note">Tax totals use the CGST, SGST, and IGST amounts saved on each billing record.</p>
                </section>

                <aside className="admin-panel billing-report-scope">
                  <span className="billing-report-scope-kicker"><CalendarDays size={14} aria-hidden="true" /> REPORT SCOPE</span>
                  <h3>Records included</h3>
                  <p>{reportRangeLabel(fromDate, toDate)}</p>
                  <div className="billing-report-source-row"><span><i className="is-website" /> Website orders</span><strong>{reportSources.website.toLocaleString('en-IN')}</strong></div>
                  <div className="billing-report-source-row"><span><i className="is-custom" /> Custom bills</span><strong>{reportSources.custom.toLocaleString('en-IN')}</strong></div>
                  <div className="billing-report-source-total"><span>Total records</span><strong>{reportInvoices.length.toLocaleString('en-IN')}</strong></div>
                  <div className="billing-report-disclaimer"><CircleAlert size={14} aria-hidden="true" /><span>Use this summary for review and reconcile with your accounting records before filing.</span></div>
                </aside>
              </div>
              {reportInvoices.length === 0 && <p className="billing-report-empty-note">No billing records were found for this period. Choose another date range to view a summary.</p>}
              {reportInvoices.length > 0 && <section className="admin-panel billing-report-register" aria-labelledby="billing-report-register-title">
                <div className="billing-report-register-heading">
                  <div><span>INVOICE DETAIL</span><h3 id="billing-report-register-title">Tax record register</h3><p>Invoice-level values for the selected report period.</p></div>
                  <strong>Showing {firstReportIndex}&ndash;{lastReportIndex} of {reportInvoices.length.toLocaleString('en-IN')}</strong>
                </div>
                <div className="billing-report-register-table-wrap">
                  <table className="billing-report-register-table">
                    <thead><tr><th>Invoice / order</th><th>Date</th><th>Customer</th><th>Supply</th><th>Taxable value</th><th>CGST</th><th>SGST</th><th>IGST</th><th>Total tax</th></tr></thead>
                    <tbody>{visibleReportInvoices.map((invoice) => <tr key={invoice.id}>
                      <td><strong>{invoice.invoiceNumber || invoice.orderId || invoice.id}</strong><small>{String(invoice.source || '').toLowerCase().includes('custom') ? 'Custom bill' : 'Website order'}</small></td>
                      <td>{invoiceDateLabel(invoice.date)}</td>
                      <td>{invoice.customerName || 'Customer'}</td>
                      <td>{invoice.igst > 0 ? 'Interstate' : invoice.cgst + invoice.sgst > 0 ? 'Tamil Nadu' : invoice.state || 'Not recorded'}</td>
                      <td>{rupees(invoice.taxableValue)}</td>
                      <td>{rupees(invoice.cgst)}</td>
                      <td>{rupees(invoice.sgst)}</td>
                      <td>{rupees(invoice.igst)}</td>
                      <td><strong>{rupees(Number(invoice.cgst || 0) + Number(invoice.sgst || 0) + Number(invoice.igst || 0))}</strong></td>
                    </tr>)}</tbody>
                    <tfoot><tr><th colSpan="4">Period totals</th><th>{rupees(report.taxable)}</th><th>{rupees(report.cgst)}</th><th>{rupees(report.sgst)}</th><th>{rupees(report.igst)}</th><th>{rupees(reportTaxTotal)}</th></tr></tfoot>
                  </table>
                </div>
                {reportPageCount > 1 && <nav className="billing-report-register-pagination" aria-label="Tax record pages">
                  <span>Showing {firstReportIndex}&ndash;{lastReportIndex} of {reportInvoices.length.toLocaleString('en-IN')} records</span>
                  <div>
                    <button type="button" disabled={currentReportPage <= 1} onClick={() => setReportPage((page) => Math.max(1, page - 1))}><ChevronLeft size={15} aria-hidden="true" /> Previous</button>
                    <small>Page {currentReportPage} of {reportPageCount}</small>
                    <button type="button" disabled={currentReportPage >= reportPageCount} onClick={() => setReportPage((page) => Math.min(reportPageCount, page + 1))}>Next <ChevronRight size={15} aria-hidden="true" /></button>
                  </div>
                </nav>}
              </section>}
            </>}
    </div>}
    {section === 'settings' && <form className="admin-panel admin-settings-form" onSubmit={handleSaveSettings}><div className="admin-panel-heading"><div><h2>GST & tax configuration</h2><small>Set seller identity, HSN codes and delivery charges.</small></div><div className="admin-table-actions"><button className="admin-button-secondary" type="button" onClick={() => window.print()}><Printer size={14} /> Print settings</button><Settings2 size={18} /></div></div><div className="admin-form-grid">{[['storeName', 'Store name'], ['address', 'Store address'], ['state', 'Seller state'], ['gstin', 'GSTIN'], ['invoicePrefix', 'Invoice prefix'], ['hsnCotton', 'Cotton HSN'], ['hsnSilk', 'Silk / Pattu HSN'], ['hsnSynthetic', 'Synthetic / Georgette HSN'], ['localMin', 'Tamil Nadu delivery minimum'], ['localMax', 'Tamil Nadu delivery maximum'], ['interstateMin', 'Other states delivery minimum'], ['interstateMax', 'Other states delivery maximum']].map(([key, label]) => <label key={key}>{label}<input value={settings[key]} onChange={(event) => setSettings((current) => ({ ...current, [key]: event.target.value }))} /></label>)}<label>GST rate<input value="5%" readOnly /></label></div><div className="admin-form-actions"><button className="admin-button-primary" type="submit"><Save size={15} /> Save tax settings</button></div></form>}
    {section === 'credit-notes' && <div className="credit-notes-page">
      <header className="credit-notes-hero">
        <div className="credit-notes-hero-copy">
          <span className="credit-notes-kicker"><FileText size={14} aria-hidden="true" /> BILLING / ADJUSTMENTS</span>
          <h1>Credit notes</h1>
          <p>Create a clear GST adjustment from its original invoice, then print the draft for your records.</p>
          <div className="credit-notes-hero-meta"><span><CircleCheck size={14} aria-hidden="true" /> Invoice-linked records</span><span><Printer size={14} aria-hidden="true" /> Print-ready drafts</span></div>
        </div>
        <div className="credit-notes-hero-actions">
          <Link className="credit-notes-secondary-action" to="/admin/aftercare">Open refund processing <ArrowRight size={14} aria-hidden="true" /></Link>
          <a className="credit-notes-primary-action" href="#credit-note-invoices">Create credit note <ArrowRight size={15} aria-hidden="true" /></a>
        </div>
      </header>

      <section className="credit-notes-summary" aria-label="Credit note summary">
        <article className="credit-notes-stat-card"><span className="credit-notes-stat-icon is-violet"><FileText size={17} aria-hidden="true" /></span><div><small>Total credit notes</small><strong>{creditStatusCounts.total}</strong><span>All recorded adjustments</span></div></article>
        <article className="credit-notes-stat-card"><span className="credit-notes-stat-icon is-amber"><Clock3 size={17} aria-hidden="true" /></span><div><small>Drafts to review</small><strong>{creditStatusCounts.draft}</strong><span>Not yet issued</span></div></article>
        <article className="credit-notes-stat-card"><span className="credit-notes-stat-icon is-green"><CircleCheck size={17} aria-hidden="true" /></span><div><small>Issued notes</small><strong>{creditStatusCounts.issued}</strong><span>Completed documents</span></div></article>
        <article className="credit-notes-stat-card credit-notes-stat-total"><span className="credit-notes-stat-icon is-rose"><WalletCards size={17} aria-hidden="true" /></span><div><small>Total credit value</small><strong>{rupees(creditStatusCounts.amount)}</strong><span>Across all credit notes</span></div></article>
      </section>

      <section className="credit-notes-panel" aria-labelledby="credit-notes-records-title">
        <div className="credit-notes-panel-heading">
          <div><span className="credit-notes-section-kicker">CREDIT REGISTER</span><h2 id="credit-notes-records-title">Recent credit notes</h2><p>Every adjustment stays connected to its source invoice and tax breakdown.</p></div>
          <button className="credit-notes-export-button" type="button" onClick={exportCreditNotes} disabled={!visibleCreditNotes.length}><ArrowDownToLine size={15} aria-hidden="true" /> Export CSV</button>
        </div>
        <div className="credit-notes-toolbar">
          <label className="credit-notes-search"><Search size={16} aria-hidden="true" /><input type="search" value={creditQuery} onChange={(event) => setCreditQuery(event.target.value)} placeholder="Search note, invoice or customer" aria-label="Search credit notes" /></label>
          <label className="credit-notes-status-filter"><span>Status</span><select value={creditStatusFilter} onChange={(event) => setCreditStatusFilter(event.target.value)} aria-label="Filter credit notes by status"><option value="all">All notes</option><option value="draft">Draft</option><option value="issued">Issued</option></select></label>
          <span className="credit-notes-result-count">{visibleCreditNotes.length} {visibleCreditNotes.length === 1 ? 'record' : 'records'}</span>
        </div>
        {!creditNotesLoaded ? <div className="credit-notes-empty-state" role="status"><span className="credit-notes-empty-icon"><FileText size={21} aria-hidden="true" /></span><strong>Loading credit notes</strong><p>Fetching your latest invoice adjustments.</p></div>
          : visibleCreditNotes.length ? <div className="credit-notes-table-wrap"><table className="credit-notes-table"><thead><tr><th>Credit note</th><th>Customer &amp; reason</th><th>Date</th><th>Tax adjustment</th><th>Credit total</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{visibleCreditNotes.map((note) => <tr key={note.id}>
            <td data-label="Credit note"><strong className="credit-notes-number">{note.id}</strong><span className="credit-notes-invoice-ref">Invoice {note.invoiceNumber || 'Unavailable'}</span></td>
            <td data-label="Customer & reason"><strong>{note.customerName || 'Customer'}</strong><span className="credit-notes-reason">{note.reason || 'Return / cancellation adjustment'}</span></td>
            <td data-label="Date" className="credit-notes-date">{invoiceDateLabel(note.date)}<span className={`credit-notes-status is-${String(note.status || 'draft').toLowerCase()}`}>{String(note.status || 'draft').replaceAll('_', ' ')}</span></td>
            <td data-label="Tax adjustment"><strong>{rupees(note.tax)}</strong><span className="credit-notes-tax-breakdown">{note.igst > 0 ? `IGST ${rupees(note.igst)}` : `CGST ${rupees(note.cgst)} · SGST ${rupees(note.sgst)}`}</span></td>
            <td data-label="Credit total" className="credit-notes-total-cell">{rupees(note.amount)}</td>
            <td data-label="Actions"><button className="credit-notes-print-button" type="button" onClick={() => printWithTemplate(note, 'credit-note')}><Printer size={14} aria-hidden="true" /><span>Print</span></button></td>
          </tr>)}</tbody></table></div> : <div className="credit-notes-empty-state"><span className="credit-notes-empty-icon"><FileText size={21} aria-hidden="true" /></span><strong>{credits.length ? 'No credit notes match these filters' : 'No credit notes yet'}</strong><p>{credits.length ? 'Try another search or status filter.' : 'Create a draft from a saved invoice to start your register.'}</p>{credits.length > 0 && <button type="button" onClick={() => { setCreditQuery(''); setCreditStatusFilter('all'); }}>Clear filters</button>}</div>}
        <div className="credit-notes-panel-footer"><span>Credit totals include the recorded GST adjustment.</span><Link to="/admin/aftercare">Review returns and refunds <ArrowRight size={14} aria-hidden="true" /></Link></div>
      </section>

      <section className="credit-notes-panel credit-notes-invoice-panel" id="credit-note-invoices" aria-labelledby="credit-note-invoices-title">
        <div className="credit-notes-panel-heading">
          <div><span className="credit-notes-section-kicker">START FROM AN INVOICE</span><h2 id="credit-note-invoices-title">Choose an invoice</h2><p>Draft a GST credit note from a saved invoice. The original bill remains the source record.</p></div>
          <span className="credit-notes-invoice-count">{bills.length} recent invoices</span>
        </div>
        <label className="credit-notes-search credit-notes-invoice-search"><Search size={16} aria-hidden="true" /><input type="search" value={creditInvoiceQuery} onChange={(event) => setCreditInvoiceQuery(event.target.value)} placeholder="Find invoice or customer" aria-label="Search invoices for a credit note" /></label>
        {!billingRecordsLoaded ? <div className="credit-notes-empty-state" role="status"><span className="credit-notes-empty-icon"><FileText size={21} aria-hidden="true" /></span><strong>Loading saved invoices</strong><p>Gathering recent billing records for credit-note creation.</p></div>
          : billingRecordsError ? <p className="admin-inline-error" role="alert">{billingRecordsError}</p>
            : visibleCreditInvoices.length ? <div className="credit-notes-invoice-list">{visibleCreditInvoices.map((invoice) => {
              const alreadyRefunded = invoiceStatusKey(invoice.paymentStatus) === 'refunded';
              const hasCreditNote = credits.some((note) => note.invoiceNumber === invoice.invoiceNumber);
              const isCreating = creatingCreditInvoice === invoice.id;
              return <article className="credit-notes-invoice-row" key={invoice.id}>
                <span className="credit-notes-invoice-file"><FileText size={17} aria-hidden="true" /></span>
                <div className="credit-notes-invoice-main"><strong>{invoice.invoiceNumber}</strong><span>{invoice.customerName || 'Customer'} · {invoiceDateLabel(invoice.date)}</span></div>
                <span className={`credit-notes-payment-status is-${invoiceStatusKey(invoice.paymentStatus)}`}>{invoiceStatusLabel(invoice.paymentStatus)}</span>
                <strong className="credit-notes-invoice-amount">{rupees(invoice.total)}</strong>
                <button className="credit-notes-draft-button" type="button" disabled={!invoice.dbInvoiceId || alreadyRefunded || hasCreditNote || Boolean(creatingCreditInvoice)} onClick={() => void handleCreateCreditNote(invoice)}>
                  {isCreating ? <><Clock3 size={14} aria-hidden="true" /> Creating…</> : alreadyRefunded ? 'Already refunded' : hasCreditNote ? 'Note already drafted' : <><FileText size={14} aria-hidden="true" /> Draft note</>}
                </button>
              </article>;
            })}</div> : <div className="credit-notes-empty-state"><span className="credit-notes-empty-icon"><Search size={21} aria-hidden="true" /></span><strong>No invoices found</strong><p>Try searching by a different invoice number or customer.</p></div>}
      </section>
    </div>}
    {section === 'transactions' && <div className="billing-transactions-page">
      <header className="transactions-hero">
        <div className="transactions-hero-copy">
          <span className="transactions-kicker"><WalletCards size={14} aria-hidden="true" /> BILLING / PAYMENTS</span>
          <h1>Transactions</h1>
          <p>See invoice-linked payment activity, fees, and estimated net amounts across your store.</p>
          <div className="transactions-hero-meta"><span><CircleCheck size={14} aria-hidden="true" /> COD and online payments</span><span><FileText size={14} aria-hidden="true" /> Website and custom invoices</span></div>
        </div>
        <div className="transactions-hero-actions">
          <button className="transactions-action-secondary" type="button" disabled={billingRecordsUnavailable || transactionRangeInvalid || !visibleTransactions.length} onClick={() => printWithTemplate({ printType: 'transactions', range: dateRangeLabel(transactionFrom, transactionTo), records: visibleTransactions }, 'transactions')}><Printer size={14} aria-hidden="true" /> Print report</button>
          <button className="transactions-action-primary" type="button" disabled={billingRecordsUnavailable || transactionRangeInvalid || !visibleTransactions.length} onClick={exportTransactions}><ArrowDownToLine size={15} aria-hidden="true" /> Export CSV</button>
        </div>
      </header>

      <section className="transactions-summary" aria-label="Transaction summary">
        <article className="transactions-stat-card"><span className="transactions-stat-icon is-violet"><WalletCards size={17} aria-hidden="true" /></span><div><small>Amount received</small><strong>{rupees(transactionSummary.gross)}</strong><span>{visibleTransactions.length} filtered records</span></div></article>
        <article className="transactions-stat-card"><span className="transactions-stat-icon is-rose"><Clock3 size={17} aria-hidden="true" /></span><div><small>Pending payments</small><strong>{rupees(transactionSummary.pending)}</strong><span>{transactionSummary.pendingCount} invoices awaiting payment</span></div></article>
      </section>

      <section className="transactions-panel" aria-labelledby="transactions-register-title">
        <div className="transactions-panel-heading">
          <div><span className="transactions-section-kicker">TRANSACTION REGISTER</span><h2 id="transactions-register-title">Payment activity</h2><p>Filter invoice records by date, status, payment method, or customer.</p></div>
          <span className="transactions-record-count">{visibleTransactions.length} {visibleTransactions.length === 1 ? 'record' : 'records'}</span>
        </div>
        <div className="transactions-toolbar">
          <label className="transactions-search"><Search size={16} aria-hidden="true" /><input type="search" value={transactionSearch} onChange={(event) => { setTransactionSearch(event.target.value); setTransactionPage(1); }} placeholder="Invoice, order, customer or phone" aria-label="Search transactions" /></label>
          <label className="transactions-filter"><span>From</span><input type="date" value={transactionFrom} onChange={(event) => { setTransactionFrom(event.target.value); setTransactionPage(1); }} aria-label="Transaction date from" /></label>
          <label className="transactions-filter"><span>To</span><input type="date" value={transactionTo} onChange={(event) => { setTransactionTo(event.target.value); setTransactionPage(1); }} aria-label="Transaction date to" /></label>
          <label className="transactions-filter"><span>Payment status</span><select value={transactionStatus} onChange={(event) => { setTransactionStatus(event.target.value); setTransactionPage(1); }} aria-label="Filter by payment status"><option value="all">All statuses</option><option value="paid">Paid</option><option value="pending">Pending</option><option value="failed">Failed</option><option value="partially_refunded">Partially refunded</option><option value="refunded">Refunded</option></select></label>
          <label className="transactions-filter"><span>Payment method</span><select value={transactionMode} onChange={(event) => { setTransactionMode(event.target.value); setTransactionPage(1); }} aria-label="Filter by payment method"><option value="all">All methods</option><option value="cod">Cash on delivery</option><option value="online">Online</option></select></label>
          {hasTransactionFilters && <button className="transactions-clear-button" type="button" onClick={() => { setTransactionSearch(''); setTransactionFrom(''); setTransactionTo(''); setTransactionStatus('all'); setTransactionMode('all'); setTransactionPage(1); }}>Clear filters</button>}
        </div>
        <div className="transactions-mode-strip"><span><i className="is-cod" aria-hidden="true" /> COD <strong>{transactionSummary.codCount}</strong></span><span><i className="is-online" aria-hidden="true" /> Online <strong>{transactionSummary.onlineCount}</strong></span><span className="transactions-filter-note">Totals update with the filters above.</span></div>
        {billingRecordsError ? <p className="admin-inline-error" role="alert">{billingRecordsError}</p>
          : !billingRecordsLoaded ? <div className="transactions-empty-state" role="status"><span className="transactions-empty-icon"><WalletCards size={21} aria-hidden="true" /></span><strong>Loading transactions</strong><p>Gathering recent invoice and payment records.</p></div>
            : transactionRangeInvalid ? <div className="transactions-empty-state"><span className="transactions-empty-icon"><CircleAlert size={21} aria-hidden="true" /></span><strong>Check the date range</strong><p>The start date should be before the end date.</p></div>
              : paginatedTransactions.length ? <div className="transactions-table-wrap"><table className="transactions-table"><thead><tr><th>Invoice / order</th><th>Date</th><th>Customer</th><th>Payment</th><th>Amount</th><th>Payment status</th></tr></thead><tbody>{paginatedTransactions.map((item) => {
                const paymentMethod = String(item.paymentMethod || '').toLowerCase() === 'cod' ? 'COD' : 'Online';
                const source = String(item.source || '').toLowerCase().includes('custom') ? 'Custom bill' : 'Website order';
                return <tr key={item.id}>
                  <td data-label="Invoice / order"><strong className="transactions-invoice-number">{item.invoiceNumber || item.orderId || item.id}</strong><span className="transactions-source">{source}</span></td>
                  <td data-label="Date">{invoiceDateLabel(item.date)}</td>
                  <td data-label="Customer"><strong>{item.customerName || 'Customer'}</strong><span className="transactions-customer-phone">{item.phone || 'Phone not recorded'}</span></td>
                  <td data-label="Payment"><span className={`transactions-payment-method is-${paymentMethod.toLowerCase()}`}>{paymentMethod}</span><span className="transactions-payment-subtitle">{paymentMethod === 'COD' ? 'Cash on delivery' : 'Prepaid invoice'}</span></td>
                  <td data-label="Amount"><strong>{rupees(item.total)}</strong></td>
                  <td data-label="Payment status"><span className={`transactions-status is-${invoiceStatusKey(item.paymentStatus)}`}><i aria-hidden="true" />{invoiceStatusLabel(item.paymentStatus)}</span></td>
                </tr>;
              })}</tbody></table></div>
                : <div className="transactions-empty-state"><span className="transactions-empty-icon"><Search size={21} aria-hidden="true" /></span><strong>{allInvoices.length ? 'No transactions match these filters' : 'No transactions yet'}</strong><p>{allInvoices.length ? 'Try changing the search, date range, status, or payment method.' : 'Transactions will appear here when invoice records are available.'}</p>{hasTransactionFilters && <button type="button" onClick={() => { setTransactionSearch(''); setTransactionFrom(''); setTransactionTo(''); setTransactionStatus('all'); setTransactionMode('all'); setTransactionPage(1); }}>Clear filters</button>}</div>}
        {paginatedTransactions.length > 0 && <div className="transactions-pagination"><span>Showing {firstTransactionIndex}–{lastTransactionIndex} of {visibleTransactions.length.toLocaleString('en-IN')} records</span>{transactionPageCount > 1 && <div><button type="button" disabled={currentTransactionPage <= 1} onClick={() => setTransactionPage((page) => Math.max(1, page - 1))}><ChevronLeft size={15} aria-hidden="true" /> Previous</button><small>Page {currentTransactionPage} of {transactionPageCount}</small><button type="button" disabled={currentTransactionPage >= transactionPageCount} onClick={() => setTransactionPage((page) => Math.min(transactionPageCount, page + 1))}>Next <ChevronRight size={15} aria-hidden="true" /></button></div>}</div>}
      </section>
    </div>}
    {printable}
  </div>;
}
