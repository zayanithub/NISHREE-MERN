import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Download, Eye, Package, Printer, RefreshCw, Search, ShoppingBag, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { adminApi } from '../adminApi';
import InvoicePrintDocument from '../../components/InvoicePrintDocument';
import { formatPrice } from '../../utils/format';
import { downloadCsv } from '../../utils/exportCsv';
import './AdminOrders.css';

const statuses = ['pending_payment', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'return_requested', 'returned'];
const orderTransitions = {
  pending_payment: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: [],
  shipped: [],
  delivered: [],
  cancelled: [],
  return_requested: [],
  returned: [],
};
const title = (value = '') => value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
const paymentTitle = (value = '') => value === 'razorpay' ? 'Razorpay (historical)' : title(value);
const paymentStatuses = ['pending', 'authorized', 'paid', 'failed', 'partially_refunded', 'refunded'];

function OrderStatusControl({ order, updating, onChange }) {
  const transitions = orderTransitions[order.orderStatus] || [];
  const statusClass = order.orderStatus === 'delivered' ? 'is-delivered'
    : order.orderStatus === 'cancelled' || order.orderStatus === 'returned' ? 'is-cancelled'
      : order.orderStatus === 'shipped' ? 'is-shipped'
        : order.orderStatus === 'processing' ? 'is-processing'
          : order.orderStatus === 'confirmed' ? 'is-confirmed'
            : order.orderStatus === 'return_requested' ? 'is-return'
              : 'is-pending';
  return <div className={`orders-status-control ${statusClass}`}>
    <span className="orders-status-badge"><i aria-hidden="true" />{title(order.orderStatus)}</span>
    <label className="orders-status-select-label">
      <span className="sr-only">Update status for {order.orderNumber}</span>
      <select aria-label={`Update status for ${order.orderNumber}`} value={order.orderStatus} disabled={updating === String(order._id) || !transitions.length} onChange={(event) => onChange(order, event.target.value)}>
        <option value={order.orderStatus}>{updating === String(order._id) ? 'Saving…' : 'Update status'}</option>
        {transitions.map((status) => <option key={status} value={status}>{title(status)}</option>)}
      </select>
    </label>
  </div>;
}

function PaymentStatusBadge({ status }) {
  const statusClass = status === 'paid' ? 'is-paid'
    : status === 'failed' || status === 'refunded' ? 'is-failed'
      : status === 'partially_refunded' ? 'is-refund'
        : 'is-awaiting';
  return <span className={`orders-payment-badge ${statusClass}`}><i aria-hidden="true" />{title(status || 'unknown')}</span>;
}

const orderItemCount = (order) => (order.items || []).reduce((count, item) => count + Number(item.quantity || 0), 0);

function OrderSearchForm({ initialSearch, onSearch }) {
  const [search, setSearch] = useState(initialSearch);

  const submit = (event) => {
    event.preventDefault();
    onSearch(search.trim());
  };

  return <form className="orders-search" onSubmit={submit}><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Order number, customer name or email" aria-label="Search orders" /><button type="submit">Search</button></form>;
}

export default function AdminOrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [exporting, setExporting] = useState(false);
  const search = searchParams.get('search') || '';
  const filter = searchParams.get('status') || '';
  const paymentFilter = searchParams.get('paymentStatus') || '';
  const requestedPage = Number(searchParams.get('page') || 1);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updating, setUpdating] = useState('');
  const selected = orders.find((order) => String(order._id) === searchParams.get('order')) || null;
  const latestPayment = selected?.payments?.[0] || null;
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await adminApi.orders({ page, limit: 20, search: search || undefined, status: filter || undefined, paymentStatus: paymentFilter || undefined });
      setOrders(result.orders || []);
      setPagination(result.pagination || { page, totalPages: 1, total: (result.orders || []).length });
      setError('');
      return result.orders || [];
    } catch (requestError) {
      setOrders([]);
      setPagination({ page, totalPages: 1, total: 0 });
      setError(requestError.response?.data?.message || 'Orders could not be loaded.');
    }
    finally { setLoading(false); }
    return [];
  }, [search, filter, paymentFilter, page]);
  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const submitSearch = (term) => {
    const next = new URLSearchParams(searchParams);
    if (term) next.set('search', term);
    else next.delete('search');
    next.delete('page');
    setSearchParams(next);
  };

  const changeFilter = (value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set('status', value);
    else next.delete('status');
    next.delete('page');
    setSearchParams(next);
  };

  const changePaymentFilter = (value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set('paymentStatus', value);
    else next.delete('paymentStatus');
    next.delete('page');
    setSearchParams(next);
  };

  const changePage = (nextPage) => {
    const next = new URLSearchParams(searchParams);
    if (nextPage > 1) next.set('page', String(nextPage));
    else next.delete('page');
    setSearchParams(next);
  };

  const exportOrders = async () => {
    setExporting(true);
    try {
      const firstPage = await adminApi.orders({ page: 1, limit: 100, search: search || undefined, status: filter || undefined, paymentStatus: paymentFilter || undefined });
      const allOrders = [...(firstPage.orders || [])];
      for (let currentPage = 2; currentPage <= (firstPage.pagination?.totalPages || 1); currentPage += 1) {
        const result = await adminApi.orders({ page: currentPage, limit: 100, search: search || undefined, status: filter || undefined, paymentStatus: paymentFilter || undefined });
        allOrders.push(...(result.orders || []));
      }
      downloadCsv('nishree-orders.csv', [
        ['Order number', (order) => order.orderNumber],
        ['Placed at', (order) => order.createdAt ? new Date(order.createdAt).toISOString() : ''],
        ['Customer', (order) => order.customerName],
        ['Email', (order) => order.customerEmail],
        ['Phone', (order) => order.customerPhone],
        ['Order status', (order) => title(order.orderStatus)],
        ['Payment method', (order) => paymentTitle(order.paymentMethod)],
        ['Payment status', (order) => title(order.paymentStatus)],
        ['Provider transaction ID', (order) => order.payments?.[0]?.phonepeTransactionId || order.payments?.[0]?.razorpayPaymentId || ''],
        ['Merchant order ID', (order) => order.payments?.[0]?.phonepeMerchantOrderId || order.payments?.[0]?.razorpayOrderId || ''],
        ['Payment date', (order) => order.payments?.[0]?.paidAt ? new Date(order.payments[0].paidAt).toISOString() : ''],
        ['Refund status', (order) => order.refunds?.map((refund) => title(refund.status)).join(', ') || ''],
        ['Refund reference', (order) => order.refunds?.map((refund) => refund.phonepeRefundId || refund.razorpayRefundId || refund.phonepeMerchantRefundId || '').filter(Boolean).join(', ') || ''],
        ['Currency', (order) => order.currency],
        ['Product subtotal (GST included)', (order) => order.subtotal],
        ['Delivery charge', (order) => order.shippingAmount],
        ['Discount', (order) => order.discountAmount],
        ['GST component recorded', (order) => order.taxAmount],
        ['Billing city', (order) => order.billingAddress?.city || order.shippingAddress?.city],
        ['Billing state', (order) => order.billingAddress?.state || order.shippingAddress?.state],
        ['Total', (order) => order.totalAmount],
        ['City', (order) => order.shippingAddress?.city],
        ['State', (order) => order.shippingAddress?.state],
        ['Postal code', (order) => order.shippingAddress?.postalCode],
      ], allOrders);
      toast.success(`Exported ${allOrders.length} orders.`);
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Orders could not be exported.');
    } finally {
      setExporting(false);
    }
  };

  const closeDetails = useCallback(() => {
    const next = new URLSearchParams(searchParams);
    next.delete('order');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (!selected) return undefined;
    const handleEscape = (event) => {
      if (event.key === 'Escape') closeDetails();
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [selected, closeDetails]);

  const updateStatus = async (order, status) => {
    if (status === order.orderStatus) return;
    setUpdating(String(order._id));
    try { await adminApi.updateOrderStatus(order._id, status); toast.success(`Order ${order.orderNumber} updated to ${title(status)}.`); await load(); }
    catch (requestError) { toast.error(requestError.response?.data?.message || 'This order status transition was not accepted.'); }
    finally { setUpdating(''); }
  };

  const collectCodPayment = async () => {
    if (!selected) return;
    setUpdating(String(selected._id));
    try {
      await adminApi.collectCodPayment(selected._id);
      toast.success(`COD collection recorded for ${selected.orderNumber}.`);
      await load();
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'COD collection could not be recorded.');
    } finally {
      setUpdating('');
    }
  };
  const printSelectedOrder = () => {
    const cleanup = () => document.body.classList.remove('admin-order-printing');
    document.body.classList.add('admin-order-printing');
    window.addEventListener('afterprint', cleanup, { once: true });
    try {
      window.print();
    } catch (error) {
      window.removeEventListener('afterprint', cleanup);
      cleanup();
      throw error;
    }
  };
  const openOrder = (order) => {
    const next = new URLSearchParams(searchParams);
    next.set('order', order._id);
    setSearchParams(next);
  };
  const pagePending = orders.filter((order) => order.orderStatus === 'pending_payment').length;
  const pagePaid = orders.filter((order) => order.paymentStatus === 'paid').length;
  const pageFulfillment = orders.filter((order) => ['confirmed', 'processing'].includes(order.orderStatus)).length;

  return <div className="admin-page admin-orders-page">
    <header className="orders-page-heading">
      <div className="orders-heading-copy">
        <span className="eyebrow"><ShoppingBag size={14} /> Customer purchases</span>
        <h1>Orders</h1>
        <p>Every purchase, payment and next step—clearly organized for your team.</p>
        <div className="orders-heading-meta"><span><i aria-hidden="true" /> Order operations</span><span>Latest customer purchases</span></div>
      </div>
      <div className="orders-heading-actions">
        <button className="orders-refresh-button" type="button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} className={loading ? 'is-spinning' : ''} /> Refresh</button>
        <button className="orders-export-button" type="button" onClick={() => void exportOrders()} disabled={exporting || !pagination.total}><Download size={15} />{exporting ? 'Preparing…' : 'Export CSV'}</button>
      </div>
    </header>

    <section className="orders-summary" aria-label="Order summary">
      <article className="orders-summary-card">
        <span className="orders-summary-icon is-total"><ShoppingBag size={18} /></span>
        <div><small>Matching orders</small><strong>{pagination.total.toLocaleString('en-IN')}</strong><span>For the current filters</span></div>
      </article>
      <article className="orders-summary-card">
        <span className="orders-summary-icon is-pending"><Clock3 size={18} /></span>
        <div><small>Awaiting payment</small><strong>{pagePending.toLocaleString('en-IN')}</strong><span>On this page</span></div>
      </article>
      <article className="orders-summary-card">
        <span className="orders-summary-icon is-fulfillment"><Package size={18} /></span>
        <div><small>In fulfillment</small><strong>{pageFulfillment.toLocaleString('en-IN')}</strong><span>On this page</span></div>
      </article>
      <article className="orders-summary-card">
        <span className="orders-summary-icon is-paid"><Wallet size={18} /></span>
        <div><small>Payment received</small><strong>{pagePaid.toLocaleString('en-IN')}</strong><span>On this page</span></div>
      </article>
    </section>

    <section className="orders-workspace" aria-labelledby="orders-list-title">
      <div className="orders-workspace-heading">
        <div><span className="eyebrow">Order management</span><h2 id="orders-list-title">Recent orders</h2><p>Open an order for its full customer, payment and fulfillment details.</p></div>
        <span className="orders-result-count">{pagination.total.toLocaleString('en-IN')} {pagination.total === 1 ? 'order' : 'orders'}</span>
      </div>
      <div className="orders-filters">
        <OrderSearchForm key={search} initialSearch={search} onSearch={submitSearch} />
        <label className="orders-filter-field"><span>Order status</span><select value={filter} onChange={(event) => changeFilter(event.target.value)}><option value="">All statuses</option><option value="open">Open orders</option>{statuses.map((item) => <option key={item} value={item}>{title(item)}</option>)}</select></label>
        <label className="orders-filter-field"><span>Payment</span><select value={paymentFilter} onChange={(event) => changePaymentFilter(event.target.value)}><option value="">Any payment</option>{paymentStatuses.map((status) => <option key={status} value={status}>{title(status)}</option>)}</select></label>
      </div>

      {error && <div className="orders-error" role="alert"><span>{error}</span><button type="button" onClick={() => void load()} disabled={loading}>Try again</button></div>}
      {loading ? <div className="orders-loading" role="status" aria-live="polite"><span className="orders-loading-mark" /><span>Loading your latest orders…</span></div> : orders.length ? <>
        <div className="orders-table-wrap">
          <table className="orders-table">
            <thead><tr><th scope="col">Order</th><th scope="col">Customer</th><th scope="col">Items</th><th scope="col">Payment</th><th scope="col">Total</th><th scope="col">Order status</th></tr></thead>
            <tbody>{orders.map((order) => <tr key={order._id}>
              <td><button className="orders-order-link" type="button" onClick={() => openOrder(order)}>{order.orderNumber}<Eye size={14} /></button><small className="orders-date"><CalendarDays size={12} />{new Date(order.createdAt).toLocaleDateString('en-IN')}</small></td>
              <td><div className="orders-customer"><strong>{order.customerName}</strong><small>{order.customerEmail}</small></div></td>
              <td><div className="orders-items-cell"><strong>{orderItemCount(order)} {orderItemCount(order) === 1 ? 'item' : 'items'}</strong><small>{order.items?.[0]?.productName || order.items?.[0]?.name || 'Order details'}</small></div></td>
              <td><div className="orders-payment-cell"><span>{paymentTitle(order.paymentMethod)}</span><PaymentStatusBadge status={order.paymentStatus} /></div></td>
              <td><strong className="orders-amount">{formatPrice(order.totalAmount, order.currency)}</strong></td>
              <td><OrderStatusControl order={order} updating={updating} onChange={updateStatus} /></td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className="orders-mobile-list">{orders.map((order) => <article className="orders-mobile-card" key={order._id}>
          <header><div><button className="orders-order-link" type="button" onClick={() => openOrder(order)}>{order.orderNumber}<Eye size={14} /></button><small className="orders-date"><CalendarDays size={12} />{new Date(order.createdAt).toLocaleDateString('en-IN')}</small></div><OrderStatusControl order={order} updating={updating} onChange={updateStatus} /></header>
          <div className="orders-mobile-customer"><strong>{order.customerName}</strong><small>{order.customerEmail}</small></div>
          <div className="orders-mobile-facts"><span><small>Items</small><strong>{orderItemCount(order)} {orderItemCount(order) === 1 ? 'item' : 'items'}</strong></span><span><small>Payment</small><strong>{paymentTitle(order.paymentMethod)}</strong><PaymentStatusBadge status={order.paymentStatus} /></span><span><small>Total</small><strong>{formatPrice(order.totalAmount, order.currency)}</strong></span></div>
          <button className="orders-mobile-details" type="button" onClick={() => openOrder(order)}>View order details <ChevronRight size={15} /></button>
        </article>)}</div>
      </> : <div className="orders-empty-state"><span className="orders-empty-icon"><ShoppingBag size={20} /></span><strong>{search || filter || paymentFilter ? 'No orders match these filters' : 'No orders yet'}</strong><p>{search || filter || paymentFilter ? 'Try another search or adjust the order and payment filters.' : 'New customer purchases will appear here.'}</p></div>}

      {!loading && pagination.totalPages > 1 && <nav className="orders-pagination" aria-label="Order pages"><button type="button" disabled={page <= 1} onClick={() => changePage(page - 1)}><ChevronLeft size={15} /> Previous</button><span>Page <strong>{page}</strong> of {pagination.totalPages}<small>{pagination.total.toLocaleString('en-IN')} matching orders</small></span><button type="button" disabled={page >= pagination.totalPages} onClick={() => changePage(page + 1)}>Next <ChevronRight size={15} /></button></nav>}
    </section>

    {selected && <div className="admin-modal-backdrop orders-detail-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDetails(); }}><section className="admin-modal admin-order-modal orders-detail-modal" role="dialog" aria-modal="true" aria-labelledby="order-details-title"><header><div><span className="eyebrow">Order details</span><h2 id="order-details-title">{selected.orderNumber}</h2></div><div className="admin-table-actions"><button className="admin-button-secondary admin-export-button" type="button" onClick={printSelectedOrder}><Printer size={15} /> Print</button><button className="admin-icon-button" type="button" onClick={closeDetails} aria-label="Close">×</button></div></header>
      <div className="admin-order-facts"><div><small>Customer</small><strong>{selected.customerName}</strong><span>{selected.customerEmail}</span><span>{selected.customerPhone}</span></div><div><small>Payment</small><strong>{paymentTitle(selected.paymentMethod)} · {title(selected.paymentStatus)}</strong><span>{title(selected.orderStatus)}</span><span>{new Date(selected.createdAt).toLocaleString('en-IN')}</span>{latestPayment?.phonepeMerchantOrderId && <span>Merchant order ID: {latestPayment.phonepeMerchantOrderId}</span>}{(latestPayment?.phonepeTransactionId || latestPayment?.razorpayPaymentId) && <span>Transaction ID: {latestPayment.phonepeTransactionId || latestPayment.razorpayPaymentId}</span>}{latestPayment?.paidAt && <span>Paid: {new Date(latestPayment.paidAt).toLocaleString('en-IN')}</span>}{selected.codCollectedAt && <span>COD collected: {new Date(selected.codCollectedAt).toLocaleString('en-IN')}</span>}{selected.paymentMethod === 'cod' && selected.orderStatus === 'delivered' && selected.paymentStatus === 'pending' && <button className="admin-button-secondary" type="button" disabled={updating === String(selected._id)} onClick={() => void collectCodPayment()}>{updating === String(selected._id) ? 'Recording…' : 'Mark COD collected'}</button>}</div></div>
      {selected.payments?.length > 0 && <><h3>Payment attempts</h3><div className="admin-order-items">{selected.payments.map((payment) => <div key={payment._id}><span>{paymentTitle(payment.paymentProvider)} · {title(payment.status)} · {formatPrice(payment.amount, payment.currency)}<small>{payment.phonepeMerchantOrderId || payment.razorpayOrderId || 'Merchant reference unavailable'}</small><small>{payment.phonepeTransactionId || payment.razorpayPaymentId || 'Transaction pending'}{payment.paidAt ? ` · ${new Date(payment.paidAt).toLocaleString('en-IN')}` : ''}</small></span><strong>{title(payment.status)}</strong></div>)}</div></>}
      {selected.refunds?.length > 0 && <><h3>Refund history</h3><div className="admin-order-items">{selected.refunds.map((refund) => <div key={refund._id}><span>{refund.refundNumber} · {title(refund.status)}<small>{refund.phonepeMerchantRefundId || refund.phonepeRefundId || refund.razorpayRefundId || refund.manualPayoutReference || 'Reference unavailable'}</small></span><strong>{formatPrice(refund.amount, selected.currency)}</strong></div>)}</div></>}
      <h3>Items</h3><div className="admin-order-items">{(selected.items || []).map((item, index) => <div key={item._id || index}><span>{item.productName || item.name || 'Saree'} × {item.quantity}</span><strong>{formatPrice(item.lineTotal, selected.currency)}</strong></div>)}</div>
      <h3>Billing summary</h3><div className="admin-order-items"><div><span>{Math.abs(Number(selected.totalAmount || 0) - (Math.max(0, Number(selected.subtotal || 0) - Number(selected.discountAmount || 0)) + Number(selected.shippingAmount || 0))) < 0.02 ? 'Products · GST included' : 'Products'}</span><strong>{formatPrice(selected.subtotal, selected.currency)}</strong></div>{Number(selected.discountAmount) > 0 && <div><span>Discount</span><strong>−{formatPrice(selected.discountAmount, selected.currency)}</strong></div>}<div><span>Delivery charge</span><strong>{formatPrice(selected.shippingAmount, selected.currency)}</strong></div></div>{Math.abs(Number(selected.totalAmount || 0) - (Math.max(0, Number(selected.subtotal || 0) - Number(selected.discountAmount || 0)) + Number(selected.shippingAmount || 0))) < 0.02 && Number(selected.taxAmount) > 0 && <p className="admin-inline-note">GST of {formatPrice(selected.taxAmount, selected.currency)} is included in product prices and is not added again.</p>}<div className="admin-order-total"><span>Order total</span><strong>{formatPrice(selected.totalAmount, selected.currency)}</strong></div>
      <h3>Shipping address</h3><address className="admin-shipping-address">{selected.shippingAddress?.fullName}<br />{selected.shippingAddress?.addressLine1}<br />{selected.shippingAddress?.addressLine2 && <>{selected.shippingAddress.addressLine2}<br /></>}{selected.shippingAddress?.city}, {selected.shippingAddress?.state} {selected.shippingAddress?.postalCode}<br />{selected.shippingAddress?.country}<br />{selected.shippingAddress?.phone}</address>
      <h3>Billing address</h3><address className="admin-shipping-address">{(selected.billingAddress || selected.shippingAddress)?.fullName}<br />{(selected.billingAddress || selected.shippingAddress)?.addressLine1}<br />{(selected.billingAddress || selected.shippingAddress)?.addressLine2 && <>{(selected.billingAddress || selected.shippingAddress).addressLine2}<br /></>}{(selected.billingAddress || selected.shippingAddress)?.city}, {(selected.billingAddress || selected.shippingAddress)?.state} {(selected.billingAddress || selected.shippingAddress)?.postalCode}<br />{(selected.billingAddress || selected.shippingAddress)?.country}<br />{(selected.billingAddress || selected.shippingAddress)?.phone}</address>
      <InvoicePrintDocument order={selected} />
    </section></div>}
  </div>;
}
