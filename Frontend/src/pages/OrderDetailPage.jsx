import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Check, CheckCircle2, CircleHelp, Clock3, Download, FileDown, Headphones, Mail, MapPin, MessageCircle, Navigation, Package, PackageCheck, Phone, Printer, RefreshCw, RotateCcw, Send, Truck, X } from 'lucide-react';
import { toast } from 'sonner';
import { customerApi } from '../api/customerApi';
import { paymentApi } from '../api/paymentApi';
import { normalizeApiError } from '../api/client';
import { ErrorState, LoadingState } from '../components/States';
import { useStoreSettings } from '../settings/useStoreSettings';
import { formatDate, formatPrice } from '../utils/format';
import ResponsiveImage from '../components/ResponsiveImage';
import { downloadInvoicePdf, downloadOrderSummary } from '../utils/orderDocuments';
import './OrderManagement.css';

const readable = (value = '') => value.replaceAll('_', ' ');
const statusClass = (value = '') => `status-${String(value).toLowerCase().replaceAll('_', '-')}`;
const paymentTone = (value = '') => {
  if (value === 'refunded' || value === 'partially_refunded') return 'account-status-payment-refunded';
  if (value === 'paid') return 'account-status-payment-success';
  if (value === 'failed') return 'account-status-payment-failed';
  if (value === 'authorized') return 'account-status-delivery-shipped';
  return 'account-status-payment-pending';
};
const paymentStatusMessage = (value = '') => ({
  pending: 'Payment is awaiting confirmation from the payment provider.',
  authorized: 'Payment has been authorized. Final payment status will update when confirmed by the provider.',
  paid: 'Payment has been confirmed for this order.',
  failed: 'Payment was not completed. You can retry if secure payment is still available for this order.',
  partially_refunded: 'A partial refund has been recorded for this order.',
  refunded: 'A refund has been recorded for this order.',
}[value] || 'Payment details will update when available.');

const shipmentSteps = [
  { status: 'confirmed', title: 'Order confirmed', detail: 'Nishree has received and confirmed your order.', Icon: Check },
  { status: 'processing', title: 'Order processing', detail: 'Your pieces are being prepared for dispatch.', Icon: Package },
  { status: 'ready_to_ship', title: 'Order packed', detail: 'Your parcel is packed and ready for courier pickup.', Icon: PackageCheck },
  { status: 'shipped', title: 'Shipped', detail: 'The courier has received your parcel.', Icon: Truck },
  { status: 'in_transit', title: 'In transit', detail: 'The latest carrier update will appear here when available.', Icon: Navigation },
  { status: 'out_for_delivery', title: 'Out for delivery', detail: 'The carrier has marked your parcel for final delivery.', Icon: MapPin },
  { status: 'delivered', title: 'Delivered', detail: 'Your parcel has reached its delivery destination.', Icon: CheckCircle2 },
];
const shipmentProgressRank = {
  confirmed: 0,
  pending: 1,
  ready_to_ship: 2,
  shipped: 3,
  in_transit: 4,
  out_for_delivery: 5,
  delivered: 6,
  delivery_failed: 5,
  returned_to_sender: 4,
};
const shipmentExceptions = {
  cancelled: { title: 'Shipment cancelled', detail: 'This shipment was cancelled. Contact customer care if you need help with your order.', Icon: X },
  delivery_failed: { title: 'Delivery attempt missed', detail: 'The carrier could not complete a delivery attempt. Check the carrier details or contact customer care for help.', Icon: AlertTriangle },
  returned_to_sender: { title: 'Returning to sender', detail: 'The carrier is returning this parcel to Nishree Attire. Contact customer care for assistance.', Icon: RotateCcw },
};
const getWhatsAppSupportUrl = (settings, orderNumber) => {
  const number = String(settings.whatsappNumber || '').replace(/[^\d]/g, '');
  if (number) {
    return `https://wa.me/${number}?text=${encodeURIComponent(`Delivery support request for order ${orderNumber}`)}`;
  }
  if (!settings.whatsappUrl) return '';
  try {
    const url = new URL(settings.whatsappUrl);
    if (!['http:', 'https:'].includes(url.protocol)) return '';
    const currentText = url.searchParams.get('text') || '';
    url.searchParams.set('text', `${currentText}${currentText ? '\n' : ''}Delivery support request · Order ID: ${orderNumber}`);
    return url.toString();
  } catch {
    return '';
  }
};
export default function OrderDetailPage() {
  const { orderId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState(null);
  const [loadedOrderId, setLoadedOrderId] = useState('');
  const [shipment, setShipment] = useState(null);
  const [shipmentError, setShipmentError] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [referenceTime, setReferenceTime] = useState(null);
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportMessage, setSupportMessage] = useState('');
  const [supportBusy, setSupportBusy] = useState(false);
  const settings = useStoreSettings();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await customerApi.order(orderId);
      setOrder(result);
      setReferenceTime(Date.now());
      setError('');
      setLoadedOrderId(orderId);
      setShipmentError('');
      try {
        const data = await customerApi.shipment(orderId);
        setShipment(data.shipment || null);
      } catch (shipmentRequestError) {
        setShipment(null);
        if (shipmentRequestError.response?.status !== 404) {
          setShipmentError(normalizeApiError(shipmentRequestError).message);
        }
      }
    } catch (requestError) { setError(normalizeApiError(requestError).message); setLoadedOrderId(orderId); }
    finally { setLoading(false); }
  }, [orderId]);

  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);

  const cancelOrder = async () => {
    if (!window.confirm('Would you like to cancel this order?')) return;
    setBusy(true);
    try { setOrder(await customerApi.cancelOrder(order._id)); toast.success('Your order was cancelled.'); }
    catch (requestError) { toast.error(normalizeApiError(requestError).message); }
    finally { setBusy(false); }
  };

  const retryPhonePePayment = async () => {
    setBusy(true);
    try {
      const initialized = await paymentApi.createPhonePeOrder(
        order._id,
        `phonepe-order-${order._id}-${crypto.randomUUID()}`,
      );
      if (!initialized.checkout?.redirectUrl) {
        throw new Error('PhonePe checkout could not be verified.');
      }
      window.location.assign(initialized.checkout.redirectUrl);
    } catch (requestError) {
      toast.error(normalizeApiError(requestError).message);
      setBusy(false);
    }
  };

  if (loading || loadedOrderId !== orderId) return <div className="page-loading"><LoadingState label="Opening your order…" /></div>;
  if (error || !order) return <div className="page-wrap"><ErrorState message={error || 'This order could not be found.'} onRetry={load} /></div>;
  const isNewCodOrder = searchParams.get('placed') === '1' && order.paymentMethod === 'cod';
  const canRetryPayment = ['phonepe', 'razorpay'].includes(order.paymentMethod) && order.orderStatus === 'pending_payment' && ['pending', 'failed'].includes(order.paymentStatus);
  const canCancel = ['pending_payment', 'confirmed'].includes(order.orderStatus) && order.paymentStatus === 'pending';
  const hasTaxBreakup = Number(order.taxAmount) > 0;
  const hasTaxInvoiceDetails = hasTaxBreakup
    && Boolean(order.sellerDetails?.gstin || settings.gstin)
    && (order.items || []).every((item) => Boolean(item.hsnCode));
  const address = shipment?.shippingAddress || order.shippingAddress;
  const destination = [address?.addressLine1, address?.addressLine2, address?.landmark, address?.city, address?.state, address?.postalCode, address?.country]
    .filter(Boolean)
    .join(', ');
  const mapUrl = destination ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(destination)}` : '';
  const isExceptionalShipment = Boolean(shipmentExceptions[shipment?.status]);
  const shipmentRank = shipment ? shipmentProgressRank[shipment.status] ?? -1 : -1;
  const showTrackingPanel = Boolean(shipment) || Boolean(shipmentError) || ['pending_payment', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'return_requested', 'returned'].includes(order.orderStatus);
  const orderFallbackUpdates = {
    pending_payment: ['Awaiting payment', 'Order preparation begins after payment is confirmed.'],
    confirmed: ['Order confirmed', 'Your order has been confirmed. Courier tracking will appear when a shipment is created.'],
    processing: ['Being prepared', 'Your order is being prepared. Courier tracking will appear when a shipment is created.'],
    shipped: ['Shipped', 'Your order is marked shipped. Carrier updates will appear when shipment tracking is available.'],
    delivered: ['Delivered', 'Your order is marked delivered. Delivery confirmation is shown below.'],
    cancelled: ['Order cancelled', 'This order was cancelled before a shipment was created.'],
    return_requested: ['Return requested', 'This order is marked as having a return request.'],
    returned: ['Order returned', 'This order is marked as returned. Contact customer care if you need help.'],
  };
  const [latestOrderUpdate, latestOrderUpdateDetail] = orderFallbackUpdates[order.orderStatus] || ['Order update unavailable', 'We do not have a newer order update yet.'];
  const phoneNumber = String(settings.supportPhone || '').replace(/[^\d+]/g, '');
  const whatsappUrl = getWhatsAppSupportUrl(settings, order.orderNumber);
  const returnWindowDays = Number(settings.returnWindowDays || 0);
  const returnDeadline = order.deliveredAt ? new Date(order.deliveredAt) : null;
  if (returnDeadline) returnDeadline.setDate(returnDeadline.getDate() + returnWindowDays);
  const returnEligible = order.orderStatus === 'delivered'
    && Boolean(returnDeadline && Number.isFinite(returnDeadline.getTime()))
    && returnWindowDays > 0
    && Boolean(referenceTime && referenceTime <= returnDeadline.getTime());

  const printOrder = () => window.print();
  const printInvoice = () => {
    document.body.dataset.printMode = 'invoice';
    const reset = () => {
      delete document.body.dataset.printMode;
      window.removeEventListener('afterprint', reset);
    };
    window.addEventListener('afterprint', reset, { once: true });
    window.setTimeout(() => window.print(), 50);
  };

  const submitSupportRequest = async (event) => {
    event.preventDefault();
    if (supportMessage.trim().length < 10) {
      toast.error('Please describe your delivery question in a little more detail.');
      return;
    }
    setSupportBusy(true);
    try {
      const ticket = await customerApi.createSupportTicket({
        orderId: String(order._id),
        category: 'delivery_issue',
        subject: `Delivery support · Order ${order.orderNumber}`,
        message: supportMessage.trim(),
      });
      setSupportMessage('');
      setSupportOpen(false);
      toast.success(`Support request ${ticket.ticketNumber} was submitted.`);
      navigate(`/account/support/${ticket._id}`);
    } catch (requestError) {
      toast.error(normalizeApiError(requestError).message);
    } finally {
      setSupportBusy(false);
    }
  };

  return (
    <div className="page-wrap order-detail-page">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link to="/account">My account</Link><span aria-hidden="true">/</span><Link to="/account/orders">Orders</Link><span aria-hidden="true">/</span><span aria-current="page">Order details</span>
      </nav>
      <header className={`order-result-banner${order.orderStatus === 'delivered' ? ' is-success' : ''}`}>
        <span className="result-icon">{order.orderStatus === 'delivered' || isNewCodOrder ? <CheckCircle2 size={23} /> : <PackageCheck size={23} />}</span>
        <div className="order-header-copy">
          <span className="eyebrow">{isNewCodOrder ? 'ORDER PLACED' : order.orderStatus === 'delivered' ? 'DELIVERY CONFIRMED' : 'ORDER DETAILS'}</span>
          <h1>Order {order.orderNumber}</h1>
          <p>{isNewCodOrder ? 'Your order has been saved. We will share updates as its status changes.' : `Placed ${formatDate(order.createdAt)} · ${order.items?.length || 0} ${(order.items?.length || 0) === 1 ? 'design' : 'designs'}`}</p>
          <div className="order-header-badges">
            <span className={`status-pill ${statusClass(order.orderStatus)}`}>Order · {readable(order.orderStatus)}</span>
            <span className={`account-status-badge ${paymentTone(order.paymentStatus)}`}>Payment · {readable(order.paymentStatus)}</span>
          </div>
        </div>
        <div className="order-print-actions" aria-label="Order documents and actions">
          <button className="order-print-button" type="button" onClick={printOrder}><Printer size={15} aria-hidden="true" /> Print order</button>
          <button className="order-print-button" type="button" onClick={() => downloadInvoicePdf(order, settings)}><FileDown size={15} aria-hidden="true" /> {hasTaxInvoiceDetails ? 'Download GST invoice' : 'Download billing summary'}</button>
          <button className="order-print-button" type="button" onClick={printInvoice}><Printer size={15} aria-hidden="true" /> {hasTaxInvoiceDetails ? 'Print GST invoice' : 'Print billing summary'}</button>
          <button className="order-print-button" type="button" onClick={() => downloadOrderSummary(order)}><Download size={15} aria-hidden="true" /> Download summary</button>
          <button className="icon-button" type="button" onClick={load} aria-label="Refresh order status"><RefreshCw size={17} aria-hidden="true" /></button>
        </div>
      </header>
    <div className="order-detail-columns"><div className="order-detail-main">
      {shipmentError && <p className="admin-inline-error" role="alert">Delivery details could not be loaded. {shipmentError}</p>}
      {showTrackingPanel && <section className="shipment-panel"><div className="shipment-panel-heading"><div><span className="eyebrow">Delivery updates</span><h2><Truck size={18} /> Shipment tracking</h2></div>{shipment?.lastTrackingUpdateAt && <span className="shipment-live-update"><span /> Updated {new Date(shipment.lastTrackingUpdateAt).toLocaleString('en-IN')}</span>}</div>
        {address && <div className="shipment-destination shipment-map-first">
          <div className="shipment-map-preview"><span className="shipment-map-street street-one" /><span className="shipment-map-street street-two" /><span className="shipment-map-no-live"><MapPin size={16} aria-hidden="true" /> Courier location unavailable</span><span className="shipment-map-label">Delivery destination</span></div>
          <div className="shipment-map-actions">
            <span className="shipment-map-disclaimer">Destination preview only · No courier GPS location or route is available.</span>
            {mapUrl && <a href={mapUrl} target="_blank" rel="noreferrer">Open destination in Maps <Navigation size={13} aria-hidden="true" /></a>}
          </div>
        </div>}
        {shipment ? <>
          <div className={`shipment-current-status${isExceptionalShipment ? ' is-exception' : ''}${shipment.status === 'delivered' ? ' is-delivered' : ''}`} aria-live="polite">
            <span className="shipment-current-icon">{(() => { const Icon = shipmentExceptions[shipment.status]?.Icon || shipmentSteps[shipmentRank]?.Icon || Truck; return <Icon size={20} />; })()}</span>
            <div><span className="shipment-current-label">Latest available delivery update</span><strong>{shipmentExceptions[shipment.status]?.title || shipmentSteps[shipmentRank]?.title || readable(shipment.status)}</strong><p>{shipmentExceptions[shipment.status]?.detail || shipmentSteps[shipmentRank]?.detail || 'Your delivery status will appear here as it is updated.'}</p></div>
          </div>
          {shipment.status === 'delivery_failed' && shipment.failureReason && <p className="shipment-exception-detail"><strong>Carrier update:</strong> {shipment.failureReason}</p>}
          <ol className={`shipment-progress${isExceptionalShipment ? ' has-exception' : ''}`} aria-label="Shipment progress">
            {shipmentSteps.map((step) => {
              const index = shipmentProgressRank[step.status];
              const complete = shipmentRank > index || (shipment.status === 'delivery_failed' && index < shipmentRank) || (shipment.status === 'returned_to_sender' && index < shipmentRank);
              const current = shipmentRank === index;
              const date = step.status === 'confirmed' ? order.confirmedAt : step.status === 'shipped' ? shipment.shippedAt : step.status === 'delivered' ? shipment.deliveredAt : current ? shipment.lastTrackingUpdateAt : null;
              const stageMessage = complete && !date ? 'Completed · carrier timestamp not provided' : current && !date ? 'Current stage · no timestamp supplied' : !complete && !current ? 'Waiting for the next available update' : step.detail;
              return <li className={`${complete ? 'is-complete' : ''}${current ? ' is-current' : ''}`} key={step.status}><span className="shipment-progress-marker">{complete ? <CheckCircle2 size={15} /> : current ? <step.Icon size={15} /> : <span>{index + 1}</span>}</span><span className="shipment-progress-copy"><strong>{step.title}</strong><small>{stageMessage}</small>{date && <time dateTime={date}>{new Date(date).toLocaleString('en-IN')}</time>}</span></li>;
            })}
            {isExceptionalShipment && (() => {
              const exception = shipmentExceptions[shipment.status];
              const ExceptionIcon = exception.Icon;
              return <li className={`is-current is-exception status-${shipment.status}`} key={shipment.status}><span className="shipment-progress-marker"><ExceptionIcon size={15} /></span><span className="shipment-progress-copy"><strong>{exception.title}</strong><small>{shipment.status === 'delivery_failed' && shipment.failureReason ? shipment.failureReason : exception.detail}</small>{shipment.lastTrackingUpdateAt && <time dateTime={shipment.lastTrackingUpdateAt}>{formatDate(shipment.lastTrackingUpdateAt)}</time>}</span></li>;
            })()}
          </ol>
          {shipment.status === 'cancelled' && <p className="shipment-next-step">Your order status is <strong>{readable(order.orderStatus)}</strong>. If you need help arranging a replacement shipment, <Link to={`/account/support?orderId=${order._id}&category=delivery_issue`}>contact customer care <ArrowRight size={13} /></Link>.</p>}
          {shipment.status === 'returned_to_sender' && <p className="shipment-next-step">For help with the next steps for your order, <Link to={`/account/support?orderId=${order._id}&category=delivery_issue`}>contact customer care <ArrowRight size={13} /></Link>.</p>}
          {(shipment.carrier || shipment.trackingNumber || shipment.estimatedDeliveryAt) && <div className="shipment-detail-grid">
            {shipment.carrier && <div className="shipment-detail-card"><span>Courier partner</span><strong>{shipment.carrier}</strong>{shipment.serviceType && <small>{readable(shipment.serviceType)} service</small>}</div>}
            {shipment.trackingNumber && <div className="shipment-detail-card"><span>Tracking number</span><strong className="shipment-tracking-number">{shipment.trackingNumber}</strong></div>}
            {shipment.estimatedDeliveryAt && <div className="shipment-detail-card"><span>Estimated delivery</span><strong>{formatDate(shipment.estimatedDeliveryAt)}</strong></div>}
            {shipment.deliveryAttempts > 0 && <div className="shipment-detail-card"><span>Delivery attempts</span><strong>{shipment.deliveryAttempts}</strong></div>}
          </div>}
          {shipment.trackingUrl && <a className="shipment-carrier-link" href={shipment.trackingUrl} target="_blank" rel="noreferrer">Open carrier tracking <ArrowRight size={14} /></a>}
          {shipment.deliveredAt && <p className="shipment-delivered-note"><CheckCircle2 size={15} /> Delivered on {formatDate(shipment.deliveredAt)}</p>}
          {shipment.deliveryNotes && <p className="shipment-delivery-notes">{shipment.deliveryNotes}</p>}
        </> : <>
          <div className="shipment-current-status">
            <span className="shipment-current-icon">{order.orderStatus === 'cancelled' ? <X size={20} /> : order.orderStatus === 'pending_payment' ? <Clock3 size={20} /> : <Package size={20} />}</span>
            <div><span className="shipment-current-label">Latest available order update</span><strong>{latestOrderUpdate}</strong><p>{latestOrderUpdateDetail}</p></div>
          </div>
          <p className="shipment-order-no-events">
            {order.orderStatus === 'cancelled'
              ? 'Shipment tracking is unavailable because this order was cancelled before dispatch.'
              : ['return_requested', 'returned'].includes(order.orderStatus)
                ? 'Carrier tracking events are not available for this order status.'
                : 'Detailed carrier tracking will appear here when a shipment record is available.'}
          </p>
        </>}
        {shipmentError && <p className="shipment-load-warning" role="alert">We could not refresh delivery details. {shipmentError}</p>}
      </section>}
      <section className="order-address-panel">
        <div className="order-address-heading">
          <MapPin size={18} aria-hidden="true" />
          <div><span className="eyebrow">DELIVERY ADDRESS</span><h2>Delivering to</h2></div>
        </div>
        {address ? (
          <>
            <div className="order-address-copy">
              <strong>{address.fullName}</strong>
              {address.addressLine1 && <span>{address.addressLine1}</span>}
              {address.addressLine2 && <span>{address.addressLine2}</span>}
              {address.landmark && <span>{address.landmark}</span>}
              <span>{[address.city, address.state, address.postalCode].filter(Boolean).join(', ')}</span>
              {address.country && <span>{address.country}</span>}
              {address.phone && <span>Phone · {address.phone}</span>}
            </div>
            {mapUrl && <div className="order-address-actions"><a href={mapUrl} target="_blank" rel="noreferrer">Open address in Maps <Navigation size={14} aria-hidden="true" /></a></div>}
          </>
        ) : <p className="order-address-empty">Delivery address is unavailable for this order.</p>}
      </section>
      <section className="order-status-panel">
        <div className="payment-panel-heading">
          <div><span className="eyebrow">PAYMENT DETAILS</span><h2>Order &amp; payment status</h2></div>
        </div>
        <div className="order-status-pair">
          <div className="order-status-item"><span>Order status</span><span className={`status-pill ${statusClass(order.orderStatus)}`}>{readable(order.orderStatus)}</span></div>
          <div className="order-status-item"><span>Payment status</span><span className={`account-status-badge ${paymentTone(order.paymentStatus)}`}>{readable(order.paymentStatus)}</span></div>
        </div>
        <p className="payment-status-message">{paymentStatusMessage(order.paymentStatus)}</p>
        {canRetryPayment && <div className="payment-pending-note"><Clock3 size={17} aria-hidden="true" /><span>This order is not marked paid until the payment service confirms it.</span></div>}
        {canRetryPayment && <button type="button" className="button button-primary" disabled={busy} onClick={retryPhonePePayment}>{busy ? 'Preparing secure payment…' : 'Continue with PhonePe'}<ArrowRight size={15} aria-hidden="true" /></button>}
        {canCancel && <button type="button" className="button button-quiet cancel-order-button" disabled={busy} onClick={cancelOrder}>{busy ? 'Cancelling…' : 'Cancel order'}</button>}
      </section>
      <section className="order-items-panel">
        <div className="section-heading-row"><div><span className="eyebrow">Your selection</span><h2>Items in this order</h2><p className="order-section-description">Every item and option included in this purchase.</p></div></div>
        {order.items?.map((item) => <article className="order-detail-item" key={item._id}>
          <div className="order-detail-image" data-image-error={!item.image ? 'true' : undefined}>
            {item.image && <ResponsiveImage src={item.image} alt={item.productName || 'Product in this order'} loading="lazy" decoding="async" width="140" height="170" sizes="(max-width: 600px) 62px, 76px" onError={(event) => { event.currentTarget.hidden = true; event.currentTarget.closest('.order-detail-image')?.setAttribute('data-image-error', 'true'); }} />}
            <span className="order-detail-image-fallback" aria-hidden="true"><Package size={22} /></span>
          </div>
          <div className="order-detail-item-copy"><strong>{item.productName}</strong>{item.categoryName && <small>Category · {item.categoryName}</small>}{item.variantName && <small>Selected option · {item.variantName}</small>}<span>SKU · {item.sku}</span><span>Quantity · {item.quantity}</span><span>{formatPrice(item.unitPrice, order.currency)} each</span>{Number(item.discountAmount) > 0 && <span>Discount · −{formatPrice(item.discountAmount, order.currency)}</span>}
            {returnEligible && <div className="order-request-links"><Link to={`/account/returns?orderId=${order._id}&orderItemId=${item._id}&type=return`}>Request return</Link><Link to={`/account/returns?orderId=${order._id}&orderItemId=${item._id}&type=exchange`}>Request exchange</Link></div>}
          </div><strong>{formatPrice(item.lineTotal, order.currency)}</strong>
        </article>)}
      </section>
      {order.orderStatus === 'delivered' && <p className="shipment-delivered-note order-delivery-confirmation"><CheckCircle2 size={16} /> Delivered on {formatDate(shipment?.deliveredAt || order.deliveredAt)}. Thank you for shopping with Nishree.</p>}
      <section className="order-support-panel">
        <div className="order-support-heading"><span className="order-support-icon"><Headphones size={20} aria-hidden="true" /></span><div><span className="eyebrow">HERE FOR YOU</span><h2>Contact Nishree</h2><p>Need help with this delivery? Your order number is included in every support request.</p></div></div>
        <div className="order-support-actions">
          <button type="button" className="button button-primary" onClick={() => setSupportOpen((open) => !open)} aria-expanded={supportOpen} aria-controls="order-support-form"><MessageCircle size={15} />{supportOpen ? 'Close support form' : 'Contact support'}</button>
          {whatsappUrl && <a className="button button-outline" href={whatsappUrl} target="_blank" rel="noreferrer"><MessageCircle size={15} />WhatsApp</a>}
          {settings.supportEmail && <a className="button button-outline" href={`mailto:${settings.supportEmail}?subject=${encodeURIComponent(`Delivery support · Order ${order.orderNumber}`)}&body=${encodeURIComponent(`Order ID: ${order.orderNumber}\n\n`)}`}><Mail size={15} />Email support</a>}
          {phoneNumber && <a className="button button-outline" href={`tel:${phoneNumber}`}><Phone size={15} />Call support</a>}
          <Link className="order-help-link" to="/faq"><CircleHelp size={15} />Order help & FAQs</Link>
        </div>
        {supportOpen && <form id="order-support-form" className="order-support-form" onSubmit={(event) => void submitSupportRequest(event)}>
          <label htmlFor="order-support-message">How can we help with this delivery?</label>
          <textarea id="order-support-message" value={supportMessage} onChange={(event) => setSupportMessage(event.target.value)} minLength={10} maxLength={3000} required placeholder="Tell us what happened or what you would like to know." />
          <small>Order ID {order.orderNumber} will be attached automatically.</small>
          <button className="button button-primary" type="submit" disabled={supportBusy}>{supportBusy ? 'Sending…' : 'Send delivery question'}<Send size={14} /></button>
        </form>}
        <div className="order-support-footer"><button type="button" className="order-report-issue" onClick={() => setSupportOpen(true)}>Report a delivery issue <ArrowRight size={14} /></button>{returnEligible && <span>Return or exchange requests are available until {formatDate(returnDeadline)}.</span>}</div>
      </section>
      </div>
      <aside className="order-detail-summary">
        <span className="eyebrow">ORDER DETAILS</span>
        <h2>Order summary</h2>
        <div className="summary-line"><span>Order ID</span><strong>{order.orderNumber}</strong></div>
        <div className="summary-line"><span>Order date</span><strong>{formatDate(order.createdAt)}</strong></div>
        <div className="summary-line"><span>Payment method</span><strong>{order.paymentMethod === 'razorpay' ? 'Razorpay (historical)' : readable(order.paymentMethod)}</strong></div>
        <div className="summary-line"><span>Payment status</span><strong>{readable(order.paymentStatus)}</strong></div>
        <div className="summary-line"><span>Taxable value</span><strong>{formatPrice(Number(order.subtotal) - Number(order.discountAmount || 0), order.currency)}</strong></div>
        {order.discountAmount > 0 && <div className="summary-line discount-line"><span>Discount{order.couponCode ? ` · ${order.couponCode}` : ''}</span><strong>−{formatPrice(order.discountAmount, order.currency)}</strong></div>}
        <div className="summary-line"><span>Shipping</span><strong>{formatPrice(order.shippingAmount, order.currency)}</strong></div>
        {order.codFee > 0 && <div className="summary-line"><span>COD fee</span><strong>{formatPrice(order.codFee, order.currency)}</strong></div>}
        {order.platformFee > 0 && <div className="summary-line"><span>Platform fee</span><strong>{formatPrice(order.platformFee, order.currency)}</strong></div>}
        <div className="summary-line"><span>CGST · 2.5%</span><strong>{formatPrice(order.cgstAmount, order.currency)}</strong></div>
        <div className="summary-line"><span>SGST · 2.5%</span><strong>{formatPrice(order.sgstAmount, order.currency)}</strong></div>
        <div className="summary-line"><span>IGST · 5%</span><strong>{formatPrice(order.igstAmount, order.currency)}</strong></div>
        <div className="summary-line order-total-line"><span>Total</span><strong>{formatPrice(order.totalAmount, order.currency)}</strong></div>
        {!hasTaxInvoiceDetails && <p className="order-tax-note">GSTIN, HSN, or GST details are incomplete. This document is not a GST tax invoice.</p>}

        <section className="order-delivery-summary" aria-label="Delivery summary">
          <h3>Delivery summary</h3>
          <div className="summary-line"><span>Current status</span><strong>{readable(shipment?.status || order.orderStatus)}</strong></div>
          {shipment?.estimatedDeliveryAt && <div className="summary-line"><span>Estimated delivery</span><strong>{formatDate(shipment.estimatedDeliveryAt)}</strong></div>}
          {shipment?.carrier && <div className="summary-line"><span>Courier partner</span><strong>{shipment.carrier}</strong></div>}
          {shipment?.trackingNumber && <div className="summary-line"><span>Tracking ID / AWB</span><strong>{shipment.trackingNumber}</strong></div>}
          {!shipment?.carrier && !shipment?.trackingNumber && <p className="order-tax-note">Courier details will appear here when available.</p>}
        </section>

        {order.billingAddress && <div className="order-address">
          <MapPin size={16} aria-hidden="true" />
          <div>
            <strong>Billing address</strong>
            <span>{order.billingAddress.fullName}</span>
            <span>{order.billingAddress.addressLine1}{order.billingAddress.addressLine2 ? `, ${order.billingAddress.addressLine2}` : ''}</span>
            <span>{[order.billingAddress.city, order.billingAddress.state, order.billingAddress.postalCode].filter(Boolean).join(', ')}</span>
            <span>{order.billingAddress.country}</span>
          </div>
        </div>}
        <Link className="text-link" to="/account/orders">View order history <ArrowRight size={14} aria-hidden="true" /></Link>
      </aside>
      </div>
    <section className="print-invoice-only" aria-hidden="true"><h1>{order.sellerDetails?.storeName || settings.storeName || 'Nishree Attire'}</h1><p className="eyebrow">{hasTaxInvoiceDetails ? 'GST TAX INVOICE' : 'ORDER SUMMARY · GST DETAILS INCOMPLETE'}</p><h2>Invoice {order.invoiceNumber || order.orderNumber}</h2><p>Invoice date: {formatDate(order.createdAt)} · Place of supply: {order.shippingAddress?.state}</p><p>{order.customerName || order.shippingAddress?.fullName} · {order.customerEmail}</p><p>Seller address: {order.sellerDetails?.address || settings.businessAddress}</p><p>Seller GSTIN: {order.sellerDetails?.gstin || settings.gstin || 'Not configured'}</p><h3>Billing address</h3><p>{[order.billingAddress?.addressLine1, order.billingAddress?.addressLine2, order.billingAddress?.city, order.billingAddress?.state, order.billingAddress?.postalCode].filter(Boolean).join(', ') || destination}</p><h3>Delivery address</h3><p>{destination}</p>{order.items?.map((item) => <div className="print-invoice-line" key={item._id}><span>{item.productName} · HSN {item.hsnCode || 'Not provided'} · Qty {item.quantity} × {formatPrice(item.unitPrice, order.currency)}</span><strong>{formatPrice(item.lineTotal, order.currency)}</strong></div>)}<div className="print-invoice-total"><p>Taxable value <strong>{formatPrice(Number(order.subtotal) - Number(order.discountAmount || 0), order.currency)}</strong></p><p>Discount <strong>−{formatPrice(order.discountAmount, order.currency)}</strong></p><p>Shipping <strong>{formatPrice(order.shippingAmount, order.currency)}</strong></p><p>COD fee <strong>{formatPrice(order.codFee, order.currency)}</strong></p><p>Platform fee <strong>{formatPrice(order.platformFee, order.currency)}</strong></p><p>CGST 2.5% <strong>{formatPrice(order.cgstAmount, order.currency)}</strong></p><p>SGST 2.5% <strong>{formatPrice(order.sgstAmount, order.currency)}</strong></p><p>IGST 5% <strong>{formatPrice(order.igstAmount, order.currency)}</strong></p><p>Total <strong>{formatPrice(order.totalAmount, order.currency)}</strong></p></div>{!hasTaxInvoiceDetails && <p>GSTIN, HSN, or GST breakup is incomplete. This document is not a GST tax invoice.</p>}<p>Payment: {readable(order.paymentMethod)} · {readable(order.paymentStatus)}</p><p>Authorized signatory for {order.sellerDetails?.storeName || settings.storeName || 'Nishree Attire'}</p><p>Transaction reference: {order.paymentDetails?.transactionId || 'Not available'} · Paid: {formatDate(order.paymentDetails?.paidAt)}</p></section>
    </div>
  );
}
