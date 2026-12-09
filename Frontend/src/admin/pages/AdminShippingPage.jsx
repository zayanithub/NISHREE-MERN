import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, CircleAlert, Download, ExternalLink, MapPin, Package, RefreshCw, Save, Search, Truck, X } from 'lucide-react';
import { toast } from 'sonner';
import { adminApi } from '../adminApi';
import { formatDate, formatPrice } from '../../utils/format';
import { downloadCsv } from '../../utils/exportCsv';
import './AdminShipping.css';

const transitions = {
  pending: ['ready_to_ship', 'cancelled'],
  ready_to_ship: ['shipped', 'cancelled'],
  shipped: ['in_transit', 'out_for_delivery', 'delivery_failed', 'returned_to_sender'],
  in_transit: ['out_for_delivery', 'delivery_failed', 'returned_to_sender'],
  out_for_delivery: ['delivered', 'delivery_failed'],
  delivery_failed: ['in_transit', 'out_for_delivery', 'returned_to_sender'],
  delivered: [],
  returned_to_sender: [],
  cancelled: ['pending'],
};

const title = (value = '') => value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
const dateInput = (value) => value ? new Date(value).toISOString().slice(0, 10) : '';
const shipmentStatuses = ['pending', 'ready_to_ship', 'shipped', 'in_transit', 'out_for_delivery', 'delivered', 'delivery_failed', 'returned_to_sender', 'cancelled'];
const emptyDraft = {
  orderId: '',
  carrier: '',
  serviceType: 'standard',
  trackingNumber: '',
  trackingUrl: '',
  estimatedDeliveryAt: '',
  deliveryNotes: '',
};

function ShipmentStatusControl({ shipment, saving, onChange }) {
  const tone = ['delivered'].includes(shipment.status) ? 'is-delivered'
    : ['delivery_failed', 'returned_to_sender', 'cancelled'].includes(shipment.status) ? 'is-attention'
      : ['shipped', 'in_transit', 'out_for_delivery'].includes(shipment.status) ? 'is-moving'
        : shipment.status === 'ready_to_ship' ? 'is-ready' : 'is-pending';
  const nextStatuses = transitions[shipment.status] || [];
  return <div className={`shipping-status-control ${tone}`}>
    <span className="shipping-status-badge"><i aria-hidden="true" />{title(shipment.status)}</span>
    <label className="shipping-status-select">
      <span className="sr-only">Update shipment status for {shipment.order?.orderNumber || 'order'}</span>
      <select aria-label={`Update shipment status for ${shipment.order?.orderNumber || 'order'}`} value={shipment.status} disabled={saving || !nextStatuses.length} onChange={(event) => onChange(shipment, event.target.value)}>
        <option value={shipment.status}>{saving ? 'Saving…' : 'Update status'}</option>
        {nextStatuses.map((status) => <option key={status} value={status}>{title(status)}</option>)}
      </select>
    </label>
  </div>;
}

export default function AdminShippingPage() {
  const [shipments, setShipments] = useState([]);
  const [orders, setOrders] = useState([]);
  const [shipmentPage, setShipmentPage] = useState(1);
  const [orderPage, setOrderPage] = useState(1);
  const [shipmentPagination, setShipmentPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [orderPagination, setOrderPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [draft, setDraft] = useState(emptyDraft);
  const [editingId, setEditingId] = useState('');
  const [editDraft, setEditDraft] = useState({});
  const [statusFilter, setStatusFilter] = useState('');
  const [trackingSearch, setTrackingSearch] = useState('');
  const [trackingFilter, setTrackingFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [orderError, setOrderError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [shipmentResult, orderResult] = await Promise.allSettled([
        adminApi.shipments({ page: shipmentPage, limit: 20, status: statusFilter || undefined, trackingNumber: trackingFilter || undefined }),
        adminApi.eligibleShipmentOrders({ page: orderPage, limit: 20 }),
      ]);
      if (shipmentResult.status === 'fulfilled') {
        const result = shipmentResult.value;
        const resultShipments = result?.shipments || [];
        setShipments(resultShipments);
        setShipmentPagination(result?.pagination || { page: shipmentPage, totalPages: 1, total: resultShipments.length });
        setError('');
      } else {
        setError(shipmentResult.reason.response?.data?.message || 'Shipping details could not be loaded.');
      }

      if (orderResult.status === 'fulfilled') {
        const result = orderResult.value;
        const resultOrders = result?.orders || [];
        const pagination = result?.pagination || { page: orderPage, totalPages: 1, total: resultOrders.length };
        setOrders(resultOrders);
        setOrderPagination(pagination);
        setOrderError('');

        const lastOrderPage = Math.max(1, pagination.totalPages || 1);
        if (orderPage > lastOrderPage) setOrderPage(lastOrderPage);
      } else {
        setOrderError(orderResult.reason.response?.data?.message || 'Eligible orders could not be loaded.');
      }
    } finally {
      setLoading(false);
    }
  }, [orderPage, shipmentPage, statusFilter, trackingFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const createShipment = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      await adminApi.createShipment({
        orderId: draft.orderId,
        carrier: draft.carrier.trim() || null,
        serviceType: draft.serviceType,
        trackingNumber: draft.trackingNumber.trim() || null,
        trackingUrl: draft.trackingUrl.trim() || null,
        estimatedDeliveryAt: draft.estimatedDeliveryAt || null,
        deliveryNotes: draft.deliveryNotes.trim(),
      });
      setDraft(emptyDraft);
      toast.success('Shipment created and linked to the order.');
      await load();
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'The shipment could not be created.');
    } finally {
      setSaving(false);
    }
  };

  const beginEdit = (shipment) => {
    setEditingId(String(shipment._id));
    setEditDraft({
      carrier: shipment.carrier || '',
      serviceType: shipment.serviceType || 'standard',
      trackingNumber: shipment.trackingNumber || '',
      trackingUrl: shipment.trackingUrl || '',
      estimatedDeliveryAt: dateInput(shipment.estimatedDeliveryAt),
      deliveryNotes: shipment.deliveryNotes || '',
    });
  };

  const saveDetails = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      await adminApi.updateShipment(editingId, {
        carrier: editDraft.carrier.trim() || null,
        serviceType: editDraft.serviceType,
        trackingNumber: editDraft.trackingNumber.trim() || null,
        trackingUrl: editDraft.trackingUrl.trim() || null,
        estimatedDeliveryAt: editDraft.estimatedDeliveryAt || null,
        deliveryNotes: editDraft.deliveryNotes.trim(),
      });
      setEditingId('');
      toast.success('Shipment details updated.');
      await load();
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Shipment details could not be updated.');
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (shipment, status) => {
    if (status === shipment.status) return;
    const details = {};
    if (shipment.status === 'cancelled' && status === 'pending') {
      const reopen = window.confirm('Reopen this shipment? The previous carrier and tracking number will be cleared so you can enter replacement details.');
      if (!reopen) return;
    }
    if (status === 'delivery_failed') {
      const failureReason = window.prompt('Enter the delivery failure reason:');
      if (!failureReason?.trim()) return;
      details.failureReason = failureReason.trim();
    }
    setSaving(true);
    try {
      await adminApi.updateShipmentStatus(shipment._id, status, details);
      toast.success(`Shipment updated to ${title(status)}.`);
      await load();
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'The shipment status could not be updated.');
    } finally {
      setSaving(false);
    }
  };

  const setDraftField = (field, value) => setDraft((current) => ({ ...current, [field]: value }));
  const setEditField = (field, value) => setEditDraft((current) => ({ ...current, [field]: value }));

  const exportShipments = async () => {
    setExporting(true);
    try {
      const firstPage = await adminApi.shipments({ page: 1, limit: 100, status: statusFilter || undefined, trackingNumber: trackingFilter || undefined });
      const allShipments = [...(firstPage.shipments || [])];
      for (let currentPage = 2; currentPage <= (firstPage.pagination?.totalPages || 1); currentPage += 1) {
        const result = await adminApi.shipments({ page: currentPage, limit: 100, status: statusFilter || undefined, trackingNumber: trackingFilter || undefined });
        allShipments.push(...(result.shipments || []));
      }
      downloadCsv('nishree-shipments.csv', [
        ['Order number', (shipment) => shipment.order?.orderNumber],
        ['Customer', (shipment) => shipment.order?.customerName],
        ['Order status', (shipment) => title(shipment.order?.orderStatus)],
        ['Carrier', (shipment) => shipment.carrier],
        ['Service type', (shipment) => title(shipment.serviceType)],
        ['Tracking number', (shipment) => shipment.trackingNumber],
        ['Tracking URL', (shipment) => shipment.trackingUrl],
        ['Shipment status', (shipment) => title(shipment.status)],
        ['Created at', (shipment) => shipment.createdAt ? new Date(shipment.createdAt).toISOString() : ''],
        ['Estimated delivery', (shipment) => shipment.estimatedDeliveryAt ? new Date(shipment.estimatedDeliveryAt).toISOString() : ''],
        ['Shipped at', (shipment) => shipment.shippedAt ? new Date(shipment.shippedAt).toISOString() : ''],
        ['Delivered at', (shipment) => shipment.deliveredAt ? new Date(shipment.deliveredAt).toISOString() : ''],
        ['Delivery attempts', (shipment) => shipment.deliveryAttempts],
        ['Failure reason', (shipment) => shipment.failureReason],
        ['Delivery notes', (shipment) => shipment.deliveryNotes],
        ['Delivery city', (shipment) => shipment.shippingAddress?.city],
        ['Delivery state', (shipment) => shipment.shippingAddress?.state],
        ['Postal code', (shipment) => shipment.shippingAddress?.postalCode],
      ], allShipments);
      toast.success(`Exported ${allShipments.length} shipments.`);
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Shipments could not be exported.');
    } finally {
      setExporting(false);
    }
  };
  const pagePending = shipments.filter((shipment) => ['pending', 'ready_to_ship'].includes(shipment.status)).length;
  const pageMoving = shipments.filter((shipment) => ['shipped', 'in_transit', 'out_for_delivery'].includes(shipment.status)).length;
  const pageAttention = shipments.filter((shipment) => ['delivery_failed', 'returned_to_sender'].includes(shipment.status)).length;

  return <div className="admin-page admin-shipping-page">
    <header className="shipping-page-heading">
      <div className="shipping-heading-copy">
        <span className="eyebrow"><Truck size={14} /> Order fulfilment</span>
        <h1>Shipping</h1>
        <p>Prepare each parcel, keep tracking details together, and follow delivery progress at a glance.</p>
        <div className="shipping-heading-meta"><span><i aria-hidden="true" /> Fulfilment workspace</span><span>{shipmentPagination.total.toLocaleString('en-IN')} shipments in view</span></div>
      </div>
      <div className="shipping-heading-actions">
        <button className="shipping-refresh-button" type="button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} className={loading ? 'is-spinning' : ''} /> Refresh</button>
        <button className="shipping-export-button" type="button" onClick={() => void exportShipments()} disabled={exporting || !shipmentPagination.total}><Download size={15} />{exporting ? 'Preparing…' : 'Export view'}</button>
      </div>
    </header>

    <section className="shipping-summary" aria-label="Shipping overview">
      <article className="shipping-summary-card"><span className="shipping-summary-icon is-total"><Package size={18} /></span><div><small>Matching shipments</small><strong>{shipmentPagination.total.toLocaleString('en-IN')}</strong><span>For the current filters</span></div></article>
      <article className="shipping-summary-card"><span className="shipping-summary-icon is-pending"><CalendarDays size={18} /></span><div><small>Awaiting dispatch</small><strong>{pagePending.toLocaleString('en-IN')}</strong><span>On this page</span></div></article>
      <article className="shipping-summary-card"><span className="shipping-summary-icon is-moving"><Truck size={18} /></span><div><small>In transit</small><strong>{pageMoving.toLocaleString('en-IN')}</strong><span>On this page</span></div></article>
      <article className="shipping-summary-card"><span className="shipping-summary-icon is-attention"><CircleAlert size={18} /></span><div><small>Needs attention</small><strong>{pageAttention.toLocaleString('en-IN')}</strong><span>On this page</span></div></article>
    </section>

    {error && <div className="shipping-error" role="alert"><span>{error}</span><button type="button" onClick={() => void load()} disabled={loading}>Try again</button></div>}

    <section className="shipping-create-card" aria-labelledby="shipping-create-title">
      <header className="shipping-section-heading">
        <div><span className="eyebrow">01 · New fulfilment</span><h2 id="shipping-create-title"><Truck size={18} /> Create a shipment</h2><p>Choose an eligible order and add its carrier information.</p></div>
        <span className="shipping-step-mark">01</span>
      </header>
      <div className="shipping-stock-note" role="note"><span><CircleAlert size={16} /></span><p><strong>Before you create it</strong> Confirmed orders move into processing and commit reserved stock when shipment creation begins. Online orders must be paid.</p></div>
      <form className="shipping-create-form" onSubmit={createShipment}>
        {orderError && <div className="shipping-error shipping-order-error" role="alert"><span>Eligible orders could not be loaded: {orderError}</span><button type="button" onClick={() => void load()} disabled={loading}>Try again</button></div>}
        <label className="shipping-field shipping-order-field"><span>Eligible order <b>*</b></span><select value={draft.orderId} onChange={(event) => setDraftField('orderId', event.target.value)} required><option value="">Choose an order</option>{orders.map((order) => <option key={order._id} value={order._id}>{order.orderNumber} · {order.customerName} · {title(order.orderStatus)}</option>)}</select><small>Only confirmed or processing orders appear here.</small></label>
        {orderPagination.totalPages > 1 && <div className="shipping-order-pagination"><span>Page {orderPage} of {orderPagination.totalPages} · {orderPagination.total} eligible orders</span><div><button type="button" disabled={orderPage <= 1 || loading} onClick={() => setOrderPage((current) => Math.max(1, current - 1))}><ChevronLeft size={14} /> Previous</button><button type="button" disabled={orderPage >= orderPagination.totalPages || loading} onClick={() => setOrderPage((current) => current + 1)}>Next <ChevronRight size={14} /></button></div></div>}
        <label className="shipping-field"><span>Carrier</span><input value={draft.carrier} onChange={(event) => setDraftField('carrier', event.target.value)} maxLength={120} placeholder="Courier or delivery partner" /></label>
        <label className="shipping-field"><span>Service type</span><select value={draft.serviceType} onChange={(event) => setDraftField('serviceType', event.target.value)}><option value="standard">Standard</option><option value="express">Express</option><option value="same_day">Same day</option><option value="other">Other</option></select></label>
        <label className="shipping-field"><span>Tracking number</span><input value={draft.trackingNumber} onChange={(event) => setDraftField('trackingNumber', event.target.value)} maxLength={100} placeholder="Enter carrier reference" /></label>
        <label className="shipping-field"><span>Tracking URL</span><input type="url" value={draft.trackingUrl} onChange={(event) => setDraftField('trackingUrl', event.target.value)} maxLength={2048} placeholder="https://" /></label>
        <label className="shipping-field"><span>Estimated delivery</span><input type="date" value={draft.estimatedDeliveryAt} onChange={(event) => setDraftField('estimatedDeliveryAt', event.target.value)} /></label>
        <label className="shipping-field shipping-field-wide"><span>Delivery notes <small>Customer-visible</small></span><textarea value={draft.deliveryNotes} onChange={(event) => setDraftField('deliveryNotes', event.target.value)} maxLength={1000} rows={2} placeholder="Optional delivery information customers can see" /></label>
        <div className="shipping-create-footer">
          <div>{!orders.length && !loading ? <p className="shipping-no-eligible">{orderError ? 'Order availability could not be checked.' : 'No confirmed or processing orders are currently eligible for shipment.'}</p> : <p>Carrier, tracking and delivery estimate can be added or updated later.</p>}</div>
          <button className="shipping-create-button" type="submit" disabled={saving || !draft.orderId}><Truck size={15} />{saving ? 'Creating shipment…' : 'Create shipment'}</button>
        </div>
      </form>
    </section>

    <section className="shipping-list-card" aria-labelledby="shipping-list-title">
      <div className="shipping-list-heading">
        <div><span className="eyebrow">02 · Delivery operations</span><h2 id="shipping-list-title">Shipment board</h2><p>Track parcels, update delivery milestones and resolve exceptions.</p></div>
        <span className="shipping-result-count">{shipmentPagination.total.toLocaleString('en-IN')} {shipmentPagination.total === 1 ? 'shipment' : 'shipments'}</span>
      </div>
      <div className="shipping-filters">
        <form className="shipping-search" onSubmit={(event) => { event.preventDefault(); setShipmentPage(1); setTrackingFilter(trackingSearch.trim()); }}><Search size={16} /><label className="sr-only" htmlFor="shipment-tracking-search">Search by exact tracking number</label><input id="shipment-tracking-search" value={trackingSearch} onChange={(event) => setTrackingSearch(event.target.value)} placeholder="Search exact tracking number" /><button type="submit">Search</button></form>
        <label className="shipping-filter-field"><span>Shipment status</span><select value={statusFilter} onChange={(event) => { setShipmentPage(1); setStatusFilter(event.target.value); }}><option value="">All statuses</option>{shipmentStatuses.map((status) => <option key={status} value={status}>{title(status)}</option>)}</select></label>
        {(statusFilter || trackingFilter) && <button className="shipping-clear-filters" type="button" onClick={() => { setStatusFilter(''); setTrackingSearch(''); setTrackingFilter(''); setShipmentPage(1); }}><X size={14} /> Clear filters</button>}
      </div>

      {loading ? <div className="shipping-loading" role="status" aria-live="polite"><span className="shipping-loading-mark" />Loading shipment records…</div> : shipments.length ? <>
        <div className="shipping-table-wrap"><table className="shipping-table">
          <thead><tr><th scope="col">Order</th><th scope="col">Carrier & tracking</th><th scope="col">Destination</th><th scope="col">Delivery window</th><th scope="col">Shipment status</th><th scope="col">Manage</th></tr></thead>
          <tbody>{shipments.map((shipment) => <tr key={shipment._id}>
            <td><div className="shipping-order-cell"><strong>{shipment.order?.orderNumber || 'Order'}</strong><small>{shipment.order?.customerName || 'Customer'}</small><small>{formatPrice(shipment.shippingCost || 0, shipment.order?.currency || 'INR')} shipping</small></div></td>
            <td><div className="shipping-carrier-cell"><strong>{shipment.carrier || 'Carrier not set'}</strong><span>{shipment.serviceType ? title(shipment.serviceType) : 'Standard'} service</span><small>{shipment.trackingNumber || 'Tracking number not set'}</small>{shipment.trackingUrl && <a href={shipment.trackingUrl} target="_blank" rel="noreferrer">Track parcel <ExternalLink size={12} /></a>}{shipment.deliveryAttempts > 0 && <small>{shipment.deliveryAttempts} delivery {shipment.deliveryAttempts === 1 ? 'attempt' : 'attempts'}</small>}{shipment.failureReason && <small className="shipping-failure-reason">{shipment.failureReason}</small>}</div></td>
            <td><div className="shipping-destination"><MapPin size={14} /><span>{[shipment.shippingAddress?.city, shipment.shippingAddress?.state].filter(Boolean).join(', ') || 'Address on order'}</span><small>{shipment.shippingAddress?.postalCode || ''}</small></div></td>
            <td><div className="shipping-delivery-date"><CalendarDays size={14} /><span>{shipment.estimatedDeliveryAt ? formatDate(shipment.estimatedDeliveryAt) : 'Not estimated'}</span></div>{shipment.deliveredAt && <small className="shipping-delivered-date">Delivered {formatDate(shipment.deliveredAt)}</small>}</td>
            <td><ShipmentStatusControl shipment={shipment} saving={saving} onChange={updateStatus} />{shipment.deliveryNotes && <small className="shipping-note-preview">{shipment.deliveryNotes}</small>}</td>
            <td><button className="shipping-edit-button" type="button" disabled={saving} onClick={() => editingId === String(shipment._id) ? setEditingId('') : beginEdit(shipment)}>{editingId === String(shipment._id) ? <><X size={14} /> Close</> : <><Save size={14} /> Edit details</>}</button></td>
          </tr>)}</tbody>
        </table></div>

        <div className="shipping-mobile-list">{shipments.map((shipment) => <article className="shipping-mobile-card" key={shipment._id}>
          <header><div><strong>{shipment.order?.orderNumber || 'Order'}</strong><small>{shipment.order?.customerName || 'Customer'} · {formatPrice(shipment.shippingCost || 0, shipment.order?.currency || 'INR')} shipping</small></div><ShipmentStatusControl shipment={shipment} saving={saving} onChange={updateStatus} /></header>
          <div className="shipping-mobile-info">
            <div><span>Carrier & service</span><strong>{shipment.carrier || 'Carrier not set'} · {title(shipment.serviceType || 'standard')}</strong></div>
            <div><span>Tracking number</span><strong>{shipment.trackingNumber || 'Not set'}</strong>{shipment.trackingUrl && <a href={shipment.trackingUrl} target="_blank" rel="noreferrer">Track parcel <ExternalLink size={12} /></a>}</div>
            <div><span>Destination</span><strong>{[shipment.shippingAddress?.city, shipment.shippingAddress?.state, shipment.shippingAddress?.postalCode].filter(Boolean).join(', ') || 'Address on order'}</strong></div>
            <div><span>Estimated delivery</span><strong>{shipment.estimatedDeliveryAt ? formatDate(shipment.estimatedDeliveryAt) : 'Not estimated'}</strong></div>
          </div>
          {shipment.failureReason && <p className="shipping-mobile-failure"><CircleAlert size={14} />{shipment.failureReason}</p>}
          {shipment.deliveryNotes && <p className="shipping-mobile-note">{shipment.deliveryNotes}</p>}
          <button className="shipping-mobile-edit" type="button" disabled={saving} onClick={() => editingId === String(shipment._id) ? setEditingId('') : beginEdit(shipment)}>{editingId === String(shipment._id) ? 'Close details' : 'Edit shipment details'}<ChevronRight size={15} /></button>
        </article>)}</div>
      </> : <div className="shipping-empty-state"><span><Package size={20} /></span><strong>{statusFilter || trackingFilter ? 'No shipments match these filters' : 'No shipments created yet'}</strong><p>{statusFilter || trackingFilter ? 'Try another tracking number or status filter.' : 'Create a shipment from an eligible order to start tracking its delivery.'}</p></div>}

      {editingId && <form className="shipping-edit-form" onSubmit={saveDetails}>
        <div className="shipping-section-heading"><div><span className="eyebrow">Shipment details</span><h2><Save size={17} /> Edit shipment</h2><p>Changes here are reflected in the customer’s order tracking page.</p></div><button type="button" className="shipping-close-edit" onClick={() => setEditingId('')} aria-label="Close shipment editor"><X size={17} /></button></div>
        <div className="shipping-edit-grid">
          <label className="shipping-field"><span>Carrier</span><input value={editDraft.carrier || ''} onChange={(event) => setEditField('carrier', event.target.value)} maxLength={120} /></label>
          <label className="shipping-field"><span>Service type</span><select value={editDraft.serviceType || 'standard'} onChange={(event) => setEditField('serviceType', event.target.value)}><option value="standard">Standard</option><option value="express">Express</option><option value="same_day">Same day</option><option value="other">Other</option></select></label>
          <label className="shipping-field"><span>Tracking number</span><input value={editDraft.trackingNumber || ''} onChange={(event) => setEditField('trackingNumber', event.target.value)} maxLength={100} /></label>
          <label className="shipping-field"><span>Tracking URL</span><input type="url" value={editDraft.trackingUrl || ''} onChange={(event) => setEditField('trackingUrl', event.target.value)} maxLength={2048} /></label>
          <label className="shipping-field"><span>Estimated delivery</span><input type="date" value={editDraft.estimatedDeliveryAt || ''} onChange={(event) => setEditField('estimatedDeliveryAt', event.target.value)} /></label>
          <label className="shipping-field shipping-field-wide"><span>Delivery notes</span><textarea value={editDraft.deliveryNotes || ''} onChange={(event) => setEditField('deliveryNotes', event.target.value)} maxLength={1000} rows={3} /></label>
        </div>
        <button className="shipping-create-button" type="submit" disabled={saving}><Save size={15} />{saving ? 'Saving changes…' : 'Save shipment details'}</button>
      </form>}
      {shipmentPagination.totalPages > 1 && <nav className="shipping-pagination" aria-label="Shipment pages"><button type="button" disabled={shipmentPage <= 1 || loading} onClick={() => setShipmentPage((current) => Math.max(1, current - 1))}><ChevronLeft size={15} /> Previous</button><span>Page <strong>{shipmentPage}</strong> of {shipmentPagination.totalPages}<small>{shipmentPagination.total.toLocaleString('en-IN')} shipments</small></span><button type="button" disabled={shipmentPage >= shipmentPagination.totalPages || loading} onClick={() => setShipmentPage((current) => current + 1)}>Next <ChevronRight size={15} /></button></nav>}
    </section>
  </div>;
}
