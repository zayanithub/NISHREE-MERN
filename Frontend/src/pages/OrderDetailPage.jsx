import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Check, CheckCircle2, CircleHelp, Clock3, Download, FileDown, Headphones, Mail, MapPin, MessageCircle, Navigation, Package, PackageCheck, Phone, Printer, RefreshCw, RotateCcw, Send, Truck, X } from 'lucide-react';
import { toast } from 'sonner';
import { customerApi } from '../api/customerApi';
import { paymentApi } from '../api/paymentApi';
import { normalizeApiError } from '../api/client';
import { useAuth } from '../auth/useAuth';
import { useCart } from '../cart/useCart';
import { ErrorState, LoadingState } from '../components/States';
import { OrderConfirmationBlock } from '../components/commerce/OrderExperienceBlocks';
import InvoicePrintDocument from '../components/InvoicePrintDocument';
import OrderPrintDocument from '../components/OrderPrintDocument';
import { useStoreSettings } from '../settings/useStoreSettings';
import { formatDate, formatPrice } from '../utils/format';
import ResponsiveImage from '../components/ResponsiveImage';
import { downloadInvoicePdf, downloadOrderSummary } from '../utils/orderDocuments';
import './OrderManagement.css';
import ParcelRouteCard from '../components/ParcelRouteCard';

const readable = (value = '') => {
  const label = String(value || '').replaceAll('_', ' ');
  return label ? `${label[0].toUpperCase()}${label.slice(1)}` : label;
};
const paymentMethodLabel = (value = '') => ({
  cod: 'Cash on delivery',
  cash_on_delivery: 'Cash on delivery',
  phonepe: 'PhonePe',
  razorpay: 'Razorpay',
  upi: 'UPI',
})[String(value || '').toLowerCase()] || readable(value);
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
  processing: 1,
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
const trackingStatusLabel = (order) => {
  const status = String(order.shipmentStatus || order.orderStatus || 'pending').toLowerCase();
  return ({
    pending: 'Preparing',
    pending_payment: 'Awaiting payment',
    confirmed: 'Preparing',
    processing: 'Preparing',
    ready_to_ship: 'Packed',
    shipped: 'On the way',
    in_transit: 'On the way',
    out_for_delivery: 'Out for delivery',
    delivered: 'Delivered',
  })[status] || readable(status);
};

const trackingStatusTone = (order) => {
  const status = String(order.shipmentStatus || order.orderStatus || '').toLowerCase();
  if (status === 'delivered') return 'is-delivered';
  if (['shipped', 'in_transit', 'out_for_delivery'].includes(status)) return 'is-on-the-way';
  return 'is-preparing';
};

const isOpenOrder = (order) => !['delivered', 'cancelled', 'returned'].includes(order.orderStatus);

const localDateInputValue = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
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
  const { user } = useAuth();
  const { addItem, setDrawerOpen } = useCart();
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
  const [trackingOrdersResult, setTrackingOrdersResult] = useState({ key: '', orders: [], error: '' });
  const [trackingOrdersRetryVersion, setTrackingOrdersRetryVersion] = useState(0);
  const [notificationPreferences, setNotificationPreferences] = useState(null);
  const [notificationPreferencesLoading, setNotificationPreferencesLoading] = useState(true);
  const [notificationPreferencesError, setNotificationPreferencesError] = useState('');
  const [notificationPreferencesRetryVersion, setNotificationPreferencesRetryVersion] = useState(0);
  const [notificationSavingChannel, setNotificationSavingChannel] = useState('');
  const [deliveryRequestForm, setDeliveryRequestForm] = useState({
    orderId,
    mode: 'day',
    date: '',
    pickupPoint: '',
    error: '',
    ticket: null,
  });
  const [deliveryRequestBusy, setDeliveryRequestBusy] = useState(false);
  const trackingOrdersKey = `${orderId}:${trackingOrdersRetryVersion}`;
  const trackingOrdersLoading = trackingOrdersResult.key !== trackingOrdersKey;
  const trackingOrdersError = trackingOrdersLoading ? '' : trackingOrdersResult.error;
  const trackingOrders = trackingOrdersLoading ? [] : trackingOrdersResult.orders;
  const currentDeliveryRequestForm = deliveryRequestForm.orderId === orderId
    ? deliveryRequestForm
    : { orderId, mode: 'day', date: '', pickupPoint: '', error: '', ticket: null };
  const {
    mode: deliveryChangeMode,
    date: preferredDeliveryDate,
    pickupPoint: preferredPickupPoint,
    error: deliveryRequestError,
    ticket: deliveryRequestTicket,
  } = currentDeliveryRequestForm;
  const updateDeliveryRequestForm = (updates) => {
    setDeliveryRequestForm((current) => ({
      ...(current.orderId === orderId
        ? current
        : { orderId, mode: 'day', date: '', pickupPoint: '', error: '', ticket: null }),
      ...updates,
      orderId,
    }));
  };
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

  useEffect(() => {
    let active = true;
    customerApi.orders({ page: 1, limit: 6, status: 'active', sort: 'latest' })
      .then((result) => {
        if (active) setTrackingOrdersResult({ key: trackingOrdersKey, orders: result.orders || [], error: '' });
      })
      .catch((requestError) => {
        if (active) {
          setTrackingOrdersResult({ key: trackingOrdersKey, orders: [], error: normalizeApiError(requestError).message });
        }
      });
    return () => { active = false; };
  }, [trackingOrdersKey]);

  useEffect(() => {
    let active = true;
    customerApi.notificationPreferences()
      .then((preferences) => {
        if (active) {
          setNotificationPreferences(preferences);
          setNotificationPreferencesError('');
        }
      })
      .catch((requestError) => {
        if (active) setNotificationPreferencesError(normalizeApiError(requestError).message);
      })
      .finally(() => {
        if (active) setNotificationPreferencesLoading(false);
      });
    return () => { active = false; };
  }, [notificationPreferencesRetryVersion]);

  const cancelOrder = async (skipConfirmation = false) => {
    if (!skipConfirmation && !window.confirm('Would you like to cancel this order?')) return false;
    setBusy(true);
    try { setOrder(await customerApi.cancelOrder(order._id)); toast.success('Your order was cancelled.'); return true; }
    catch (requestError) { toast.error(normalizeApiError(requestError).message); return false; }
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
  const activeTrackingOrders = trackingOrders.filter(isOpenOrder);
  if (isOpenOrder(order) && !activeTrackingOrders.some((trackingOrder) => trackingOrder._id === order._id)) {
    activeTrackingOrders.unshift(order);
  }
  const canRequestDeliveryChange = Boolean(
    isOpenOrder(order) && shipment && !['delivered', 'cancelled', 'returned_to_sender'].includes(shipment.status),
  );
  const todayDate = localDateInputValue();
  const address = shipment?.shippingAddress || order.shippingAddress;
  const addressLocality = [address?.city, address?.state, address?.postalCode].filter(Boolean).join(', ');
  const destination = [address?.addressLine1, address?.addressLine2, address?.landmark, address?.city, address?.state, address?.postalCode, address?.country]
    .filter(Boolean)
    .join(', ');
  const mapUrl = destination ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(destination)}` : '';
  const isExceptionalShipment = Boolean(shipmentExceptions[shipment?.status]);
  const shipmentRank = shipment ? shipmentProgressRank[shipment.status] ?? -1 : -1;
  const showTrackingPanel = Boolean(shipment) || Boolean(shipmentError) || ['pending_payment', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'return_requested', 'returned'].includes(order.orderStatus);
  const preShipmentRouteAvailable = !shipment && !shipmentError && ['pending_payment', 'confirmed', 'processing'].includes(order.orderStatus);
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

  const printDocument = (mode) => {
    document.body.dataset.printMode = mode;
    const reset = () => {
      delete document.body.dataset.printMode;
      window.removeEventListener('afterprint', reset);
    };
    window.addEventListener('afterprint', reset, { once: true });
    window.setTimeout(() => window.print(), 50);
  };
  const printInvoice = () => printDocument('invoice');
  const printOrder = () => printDocument('order');
  const productSubtotal = Math.max(0, Number(order.subtotal || 0));
  const productAfterDiscount = Math.max(0, productSubtotal - Number(order.discountAmount || 0));
  const currentPricing = Math.abs(Number(order.totalAmount || 0) - (productAfterDiscount + Number(order.shippingAmount || 0))) < 0.02;
  const confirmationLines = (order.items || []).map((item) => ({
    id: item._id,
    name: item.productName || 'Product',
    variant: item.variantName,
    price: item.unitPrice,
    qty: item.quantity,
    lineTotal: item.lineTotal,
    image: item.image,
    product: item.product,
    variantId: item.variant,
  }));
  const estimatedArrival = shipment?.estimatedDeliveryAt ? new Date(shipment.estimatedDeliveryAt) : null;
  const arrivalKey = estimatedArrival && Number.isFinite(estimatedArrival.getTime())
    ? `${estimatedArrival.getFullYear()}${String(estimatedArrival.getMonth() + 1).padStart(2, '0')}${String(estimatedArrival.getDate()).padStart(2, '0')}`
    : '';
  const confirmationAddress = address
    ? [address.fullName, address.addressLine1, address.addressLine2, address.landmark, address.city, address.state, address.postalCode, address.country, address.phone].filter(Boolean)
    : [];
  const confirmationPaymentMethod = order.paymentMethod === 'cod'
    ? 'Cash on delivery'
    : paymentMethodLabel(order.paymentMethod);
  const cancellationMessage = order.paymentMethod === 'cod' && ['pending', 'failed'].includes(order.paymentStatus)
    ? 'Your cash-on-delivery order was cancelled before payment was collected.'
    : order.paymentStatus === 'refunded'
      ? 'Your order is cancelled and a refund has been recorded.'
      : `Your order is cancelled. Payment status: ${readable(order.paymentStatus)}. Any applicable refund status is shown below.`;
  const buyAgain = async (line) => {
    const productId = line.product?._id || line.product;
    const variantId = line.variantId?._id || line.variantId;
    if (!productId) {
      toast.error('This product is no longer available to add again.');
      return false;
    }
    try {
      await addItem(String(productId), Number(line.qty) || 1, variantId ? String(variantId) : undefined, { openDrawer: false, notify: false });
      setDrawerOpen(true);
      toast.success(`${line.name} added to your bag.`);
      return true;
    } catch (requestError) {
      toast.error(normalizeApiError(requestError).message);
      return false;
    }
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

  const saveNotificationPreference = async (field, enabled) => {
    setNotificationSavingChannel(field);
    setNotificationPreferencesError('');
    try {
      const updatedPreferences = await customerApi.updateNotificationPreferences({ [field]: enabled });
      setNotificationPreferences(updatedPreferences);
      toast.success(`${field === 'emailNotifications' ? 'Email' : 'SMS'} notification preference updated.`);
    } catch (requestError) {
      setNotificationPreferencesError(normalizeApiError(requestError).message);
    } finally {
      setNotificationSavingChannel('');
    }
  };

  const submitDeliveryChangeRequest = async (event) => {
    event.preventDefault();
    const preference = deliveryChangeMode === 'day'
      ? `Preferred delivery date: ${formatDate(new Date(`${preferredDeliveryDate}T00:00:00`))}.`
      : `Requested pickup point: ${preferredPickupPoint.trim()}.`;
    const subject = `Delivery change request · Order ${order.orderNumber}`;
    const message = [
      `Delivery change request for order ${order.orderNumber}.`,
      preference,
      'Please confirm whether the courier can accommodate this request. This request is not a confirmed delivery change.',
    ].join('\n');

    setDeliveryRequestBusy(true);
    updateDeliveryRequestForm({ error: '' });
    try {
      const ticket = await customerApi.createSupportTicket({
        orderId: String(order._id),
        category: 'delivery_issue',
        subject,
        message,
      });
      updateDeliveryRequestForm({ ticket, date: '', pickupPoint: '' });
      toast.success(`Delivery request ${ticket.ticketNumber} was sent to customer care.`);
    } catch (requestError) {
      updateDeliveryRequestForm({ error: normalizeApiError(requestError).message });
    } finally {
      setDeliveryRequestBusy(false);
    }
  };

  return (
    <div className="page-wrap order-detail-page">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link to="/account">My account</Link><span aria-hidden="true">/</span><Link to="/account/orders">Orders</Link><span aria-hidden="true">/</span><span aria-current="page">Order details</span>
      </nav>
      <header className="tracking-page-heading">
        <div>
          <h1>Track your parcels</h1>
          <p>Choose an order to see its latest available delivery update.</p>
        </div>
        <div className="order-print-actions" aria-label="Order documents and actions">
          <button className="order-print-button" type="button" onClick={printOrder}><Printer size={15} aria-hidden="true" /> Print order</button>
          <button className="order-print-button" type="button" onClick={() => downloadInvoicePdf(order, settings)}><FileDown size={15} aria-hidden="true" /> Billing PDF</button>
          <button className="order-print-button" type="button" onClick={printInvoice}><Printer size={15} aria-hidden="true" /> Print billing summary</button>
          <button className="order-print-button" type="button" onClick={() => downloadOrderSummary(order)}><Download size={15} aria-hidden="true" /> Download summary</button>
          <button className="icon-button" type="button" onClick={load} aria-label="Refresh order and delivery status"><RefreshCw size={17} aria-hidden="true" /></button>
        </div>
      </header>
      <section className="tracking-order-switcher" aria-labelledby="tracking-orders-heading">
        <div className="tracking-switcher-heading">
          <h2 id="tracking-orders-heading">Active orders</h2>
          <Link to="/account/orders">View all orders <ArrowRight size={14} aria-hidden="true" /></Link>
        </div>
        {trackingOrdersLoading ? <LoadingState label="Loading orders…" /> : trackingOrdersError ? (
          <p className="tracking-orders-error" role="alert">
            Your active orders could not be loaded. {trackingOrdersError}
            <button type="button" onClick={() => setTrackingOrdersRetryVersion((version) => version + 1)}>Try again</button>
          </p>
        ) : activeTrackingOrders.length ? (
          <nav className="tracking-order-list" aria-label="Select an order to track">
            {activeTrackingOrders.map((trackingOrder) => {
              const items = Array.isArray(trackingOrder.items) ? trackingOrder.items : [];
              const itemCount = items.reduce((count, item) => count + Number(item.quantity || 0), 0);
              const selected = trackingOrder._id === order._id;
              return (
                <Link
                  to={`/account/orders/${trackingOrder._id}`}
                  className={`tracking-order-card${selected ? ' is-selected' : ''}`}
                  aria-current={selected ? 'page' : undefined}
                  key={trackingOrder._id}
                >
                  <span className="tracking-order-thumbnails" aria-hidden="true">
                    {items.slice(0, 3).map((item, index) => (
                      <span className="tracking-order-thumbnail" key={item._id || `${item.sku || item.productName}-${index}`}>
                        {item.image
                          ? <ResponsiveImage src={item.image} alt="" loading="lazy" decoding="async" width="44" height="52" sizes="44px" />
                          : <Package size={17} />}
                      </span>
                    ))}
                    {items.length > 3 && <span className="tracking-order-thumbnail-more">+{items.length - 3}</span>}
                  </span>
                  <span className="tracking-order-copy">
                    <strong>Order {trackingOrder.orderNumber}</strong>
                    <span>{itemCount} {itemCount === 1 ? 'piece' : 'pieces'} · {formatPrice(trackingOrder.totalAmount, trackingOrder.currency)}</span>
                    <span className={`tracking-order-status ${trackingStatusTone(trackingOrder)}`}>{trackingStatusLabel(trackingOrder)}</span>
                  </span>
                  <ArrowRight className="tracking-order-arrow" size={16} aria-hidden="true" />
                </Link>
              );
            })}
          </nav>
        ) : (
          <p className="tracking-orders-empty">No active orders to track right now. <Link to="/account/orders">Browse your order history</Link>.</p>
        )}
      </section>
      {isNewCodOrder && <>
        <OrderConfirmationBlock
          orderNumber={order.orderNumber}
          customerName={user?.name || order.customerName}
          email={user?.email || order.customerEmail}
          lines={confirmationLines}
          subtotal={order.subtotal}
          discount={order.discountAmount}
          shipping={order.shippingAmount}
          codFee={order.codFee}
          platformFee={order.platformFee}
          total={order.totalAmount}
          currency={order.currency}
          address={confirmationAddress}
          delivery={{
            method: shipment?.carrier || shipment?.serviceType || '',
            window: arrivalKey ? formatDate(estimatedArrival) : '',
            start: arrivalKey,
            end: arrivalKey,
            status: shipment?.status || order.orderStatus,
          }}
          payment={{ method: confirmationPaymentMethod, status: readable(order.paymentStatus) }}
          canCancel={canCancel}
          isCancelled={order.orderStatus === 'cancelled'}
          cancellationMessage={cancellationMessage}
          signedIn={Boolean(user)}
          onBuyAgain={buyAgain}
          onCancel={() => cancelOrder(true)}
          onDownloadReceipt={() => downloadOrderSummary(order)}
        />
        <div className="order-print-actions order-confirmation-print-actions" aria-label="Order documents and actions">
          <button className="order-print-button" type="button" onClick={printOrder}><Printer size={15} aria-hidden="true" /> Print order</button>
          <button className="order-print-button" type="button" onClick={() => downloadInvoicePdf(order, settings)}><FileDown size={15} aria-hidden="true" /> Download billing PDF</button>
          <button className="order-print-button" type="button" onClick={printInvoice}><Printer size={15} aria-hidden="true" /> Print billing summary</button>
          <button className="icon-button" type="button" onClick={load} aria-label="Refresh order status"><RefreshCw size={17} aria-hidden="true" /></button>
        </div>
      </>}
    <div className="tracking-layout">
      <div className="tracking-main">
      {showTrackingPanel && <section className="shipment-panel"><div className="shipment-panel-heading"><div><h2>Delivery for {order.orderNumber}</h2><p>{shipment ? 'Latest available carrier update and parcel details.' : shipmentError ? 'Showing your latest order update while delivery details are unavailable.' : 'Order progress before courier handoff. Carrier details will appear after dispatch.'}</p></div>{shipment?.lastTrackingUpdateAt && <span className="shipment-live-update"><span /> Updated {formatDate(shipment.lastTrackingUpdateAt)}</span>}</div>
        {shipment ? <>
          <ParcelRouteCard
            order={order}
            shipment={shipment}
            rank={shipmentRank}
            maxRank={shipmentSteps.length - 1}
            statusLabel={shipmentExceptions[shipment.status]?.title || shipmentSteps[shipmentRank]?.title || readable(shipment.status)}
          />
          <div className={`shipment-current-status${isExceptionalShipment ? ' is-exception' : ''}${shipment.status === 'delivered' ? ' is-delivered' : ''}`} aria-live="polite">
            <span className="shipment-current-icon">{(() => { const Icon = shipmentExceptions[shipment.status]?.Icon || shipmentSteps[shipmentRank]?.Icon || Truck; return <Icon size={20} />; })()}</span>
            <div><span className="shipment-current-label">Latest available delivery update</span><strong>{shipmentExceptions[shipment.status]?.title || shipmentSteps[shipmentRank]?.title || readable(shipment.status)}</strong><p>{shipmentExceptions[shipment.status]?.detail || shipmentSteps[shipmentRank]?.detail || 'Your delivery status will appear here as it is updated.'}</p></div>
          </div>
          {shipment.status === 'delivery_failed' && shipment.failureReason && <p className="shipment-exception-detail"><strong>Carrier update:</strong> {shipment.failureReason}</p>}
          <ol className={`shipment-progress tracking-status-list${isExceptionalShipment ? ' has-exception' : ''}`} aria-label="Shipment progress">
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
          {shipment.deliveryAttempts > 0 && <p className="tracking-service-type">Recorded delivery attempts: {shipment.deliveryAttempts}</p>}
          {shipment.deliveredAt && <p className="shipment-delivered-note"><CheckCircle2 size={15} /> Delivered on {formatDate(shipment.deliveredAt)}</p>}
          {shipment.deliveryNotes && <p className="shipment-delivery-notes">{shipment.deliveryNotes}</p>}
        </> : <>
          {preShipmentRouteAvailable
            ? <ParcelRouteCard order={order} statusLabel={latestOrderUpdate} statusDetail={latestOrderUpdateDetail} />
            : <>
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
        </>}
        {shipmentError && <p className="shipment-load-warning" role="alert">We could not refresh delivery details. {shipmentError}</p>}
      </section>}
      </div>
      <aside className="tracking-side-stack">
        <section className="tracking-side-panel tracking-delivery-options" aria-labelledby="tracking-delivery-options-heading">
          <h2 id="tracking-delivery-options-heading">Delivery options</h2>
          {deliveryRequestTicket ? (
            <div className="tracking-request-confirmation" role="status" aria-live="polite">
              <CheckCircle2 size={19} aria-hidden="true" />
              <div>
                <strong>Request sent to customer care</strong>
                <p>Your parcel has not been rescheduled. We’ll confirm whether the carrier can accommodate your request.</p>
                <Link to={`/account/support/${deliveryRequestTicket._id}`}>View request {deliveryRequestTicket.ticketNumber} <ArrowRight size={14} aria-hidden="true" /></Link>
              </div>
            </div>
          ) : canRequestDeliveryChange ? (
            <>
              <p>Ask us to request a different delivery day or pickup point. A change is not confirmed until the carrier approves it.</p>
              <div className="tracking-delivery-modes" role="group" aria-label="Delivery change request type">
                <button type="button" aria-pressed={deliveryChangeMode === 'day'} onClick={() => updateDeliveryRequestForm({ mode: 'day', error: '' })}>Another day</button>
                <button type="button" aria-pressed={deliveryChangeMode === 'pickup'} onClick={() => updateDeliveryRequestForm({ mode: 'pickup', error: '' })}>Pickup point</button>
              </div>
              <form className="tracking-delivery-request-form" onSubmit={(event) => void submitDeliveryChangeRequest(event)}>
                {deliveryChangeMode === 'day' ? (
                  <label htmlFor="preferred-delivery-date">
                    Preferred delivery date
                    <input id="preferred-delivery-date" name="preferredDeliveryDate" type="date" autoComplete="off" min={todayDate} required value={preferredDeliveryDate} onChange={(event) => updateDeliveryRequestForm({ date: event.target.value })} />
                  </label>
                ) : (
                  <label htmlFor="preferred-pickup-point">
                    Pickup point name or address
                    <input id="preferred-pickup-point" name="preferredPickupPoint" type="text" autoComplete="off" minLength={4} maxLength={180} required value={preferredPickupPoint} onChange={(event) => updateDeliveryRequestForm({ pickupPoint: event.target.value })} placeholder="Enter a nearby pickup location…" />
                  </label>
                )}
                {deliveryRequestError && <p className="tracking-form-error" role="alert">{deliveryRequestError}</p>}
                <button className="button button-primary" type="submit" disabled={deliveryRequestBusy}>
                  {deliveryRequestBusy ? 'Sending request…' : 'Send request to support'} <ArrowRight size={15} aria-hidden="true" />
                </button>
              </form>
            </>
          ) : (
            <p className="tracking-options-unavailable">
              {shipment ? 'Delivery changes are no longer available for this parcel.' : 'Delivery options appear after a shipment is created.'}
              {' '}<Link to={`/account/support?orderId=${order._id}&category=delivery_issue`}>Contact customer care</Link>
            </p>
          )}
        </section>

        <section className="tracking-side-panel tracking-notifications-panel" aria-labelledby="tracking-notifications-heading">
          <h2 id="tracking-notifications-heading">Delivery updates</h2>
          <p>These preferences apply to order and delivery messages for your account.</p>
          {notificationPreferencesLoading ? <LoadingState label="Loading notification preferences…" /> : notificationPreferencesError ? (
            <p className="tracking-preferences-error" role="alert">
              Notification preferences could not be loaded. {notificationPreferencesError}
              <button type="button" onClick={() => { setNotificationPreferencesLoading(true); setNotificationPreferencesRetryVersion((version) => version + 1); }}>Try again</button>
            </p>
          ) : notificationPreferences ? (
            <div className="tracking-notification-switches">
              <label className="tracking-notification-switch">
                <span><strong>SMS updates</strong><small>{user?.phone || 'Uses the phone number on your account.'}</small></span>
                <input type="checkbox" role="switch" checked={Boolean(notificationPreferences.smsNotifications)} disabled={Boolean(notificationSavingChannel)} onChange={(event) => void saveNotificationPreference('smsNotifications', event.target.checked)} />
              </label>
              <label className="tracking-notification-switch">
                <span><strong>Email updates</strong><small>{user?.email || 'Uses the email address on your account.'}</small></span>
                <input type="checkbox" role="switch" checked={Boolean(notificationPreferences.emailNotifications)} disabled={Boolean(notificationSavingChannel)} onChange={(event) => void saveNotificationPreference('emailNotifications', event.target.checked)} />
              </label>
            </div>
          ) : <p className="tracking-preferences-error" role="alert">Notification preferences are unavailable right now.</p>}
        </section>
      </aside>
    </div>
    <div className="order-detail-columns"><div className="order-detail-main">
      <section className="order-address-panel">
        <div className="order-address-heading">
          <MapPin size={18} aria-hidden="true" />
          <div><h2>Delivering to</h2></div>
        </div>
        {address ? (
          <>
            <div className="order-address-copy">
              <strong>{address.fullName}</strong>
              {address.addressLine1 && <span>{address.addressLine1}</span>}
              {address.addressLine2 && <span>{address.addressLine2}</span>}
              {address.landmark && <span>{address.landmark}</span>}
              {addressLocality && <span>{addressLocality}</span>}
              {address.country && <span>{address.country}</span>}
              {address.phone && <span>Phone · {address.phone}</span>}
            </div>
            {mapUrl && <div className="order-address-actions"><a href={mapUrl} target="_blank" rel="noreferrer">Open address in Maps <Navigation size={14} aria-hidden="true" /></a></div>}
          </>
        ) : <p className="order-address-empty">Delivery address is unavailable for this order.</p>}
      </section>
      <section className="order-status-panel">
        <div className="payment-panel-heading">
          <div><h2>Order &amp; payment status</h2></div>
        </div>
        <div className="order-status-pair">
          <div className="order-status-item"><span>Order status</span><span className={`status-pill ${statusClass(order.orderStatus)}`}>{readable(order.orderStatus)}</span></div>
          <div className="order-status-item"><span>Payment status</span><span className={`account-status-badge ${paymentTone(order.paymentStatus)}`}>{readable(order.paymentStatus)}</span></div>
        </div>
        <p className="payment-status-message">{paymentStatusMessage(order.paymentStatus)}</p>
        {canRetryPayment && <div className="payment-pending-note"><Clock3 size={17} aria-hidden="true" /><span>This order is not marked paid until the payment service confirms it.</span></div>}
        {canRetryPayment && <button type="button" className="button button-primary" disabled={busy} onClick={retryPhonePePayment}>{busy ? 'Preparing secure payment…' : 'Continue with PhonePe'}<ArrowRight size={15} aria-hidden="true" /></button>}
        {canCancel && !isNewCodOrder && <button type="button" className="button button-quiet cancel-order-button" disabled={busy} onClick={() => void cancelOrder()}>{busy ? 'Cancelling…' : 'Cancel order'}</button>}
      </section>
      <section className="order-items-panel">
        <div className="section-heading-row"><div><h2>Items in this order</h2><p className="order-section-description">Every item and option included in this purchase.</p></div></div>
        {order.items?.map((item) => <article className="order-detail-item" key={item._id}>
          <div className="order-detail-image" data-image-error={!item.image ? 'true' : undefined}>
            {item.image && <ResponsiveImage src={item.image} alt={item.productName || 'Product in this order'} loading="lazy" decoding="async" width="140" height="170" sizes="(max-width: 600px) 62px, 76px" onError={(event) => { event.currentTarget.hidden = true; event.currentTarget.closest('.order-detail-image')?.setAttribute('data-image-error', 'true'); }} />}
            <span className="order-detail-image-fallback" aria-hidden="true"><Package size={22} /></span>
          </div>
          <div className="order-detail-item-copy"><strong>{item.productName}</strong>{item.categoryName && <small>Category · {item.categoryName}</small>}{item.variantName && <small>Selected option · {item.variantName}</small>}{item.sku && <span>SKU · {item.sku}</span>}<span>Quantity · {item.quantity}</span><span>{formatPrice(item.unitPrice, order.currency)} each</span>{Number(item.discountAmount) > 0 && <span>Discount · −{formatPrice(item.discountAmount, order.currency)}</span>}
            {returnEligible && <div className="order-request-links"><Link to={`/account/returns?orderId=${order._id}&orderItemId=${item._id}&type=return`}>Request return</Link><Link to={`/account/returns?orderId=${order._id}&orderItemId=${item._id}&type=exchange`}>Request exchange</Link></div>}
          </div><strong>{formatPrice(item.lineTotal, order.currency)}</strong>
        </article>)}
      </section>
      {order.orderStatus === 'delivered' && <p className="shipment-delivered-note order-delivery-confirmation"><CheckCircle2 size={16} /> Delivered on {formatDate(shipment?.deliveredAt || order.deliveredAt)}. Thank you for shopping with Nishree.</p>}
      <section className="order-support-panel">
        <div className="order-support-heading"><span className="order-support-icon"><Headphones size={20} aria-hidden="true" /></span><div><h2>Contact Nishree</h2><p>Need help with this delivery? Your order number is included in every support request.</p></div></div>
        <div className="order-support-actions">
          <button type="button" className="button button-primary" onClick={() => setSupportOpen((open) => !open)} aria-expanded={supportOpen} aria-controls="order-support-form"><MessageCircle size={15} />{supportOpen ? 'Close support form' : 'Contact support'}</button>
          {whatsappUrl && <a className="button button-outline" href={whatsappUrl} target="_blank" rel="noreferrer"><MessageCircle size={15} />WhatsApp</a>}
          {settings.supportEmail && <a className="button button-outline" href={`mailto:${settings.supportEmail}?subject=${encodeURIComponent(`Delivery support · Order ${order.orderNumber}`)}&body=${encodeURIComponent(`Order ID: ${order.orderNumber}\n\n`)}`}><Mail size={15} />Email support</a>}
          {phoneNumber && <a className="button button-outline" href={`tel:${phoneNumber}`}><Phone size={15} />Call support</a>}
          <Link className="order-help-link" to="/faq"><CircleHelp size={15} />Order help & FAQs</Link>
        </div>
        {supportOpen && <form id="order-support-form" className="order-support-form" onSubmit={(event) => void submitSupportRequest(event)}>
          <label htmlFor="order-support-message">How can we help with this delivery?</label>
          <textarea id="order-support-message" name="supportMessage" autoComplete="off" value={supportMessage} onChange={(event) => setSupportMessage(event.target.value)} minLength={10} maxLength={3000} required placeholder="Tell us what happened or what you’d like to know…" />
          <small>Order ID {order.orderNumber} will be attached automatically.</small>
          <button className="button button-primary" type="submit" disabled={supportBusy}>{supportBusy ? 'Sending…' : 'Send delivery question'}<Send size={14} /></button>
        </form>}
        <div className="order-support-footer"><button type="button" className="order-report-issue" onClick={() => setSupportOpen(true)}>Report a delivery issue <ArrowRight size={14} /></button>{returnEligible && <span>Return or exchange requests are available until {formatDate(returnDeadline)}.</span>}</div>
      </section>
      </div>
      <aside className="order-detail-summary" aria-labelledby="order-summary-heading">
          <h2 id="order-summary-heading">Order summary</h2>
          <div className="summary-line"><span>Order ID</span><strong>{order.orderNumber}</strong></div>
          <div className="summary-line"><span>Order date</span><strong>{formatDate(order.createdAt)}</strong></div>
          <div className="summary-line"><span>Payment method</span><strong>{order.paymentMethod === 'razorpay' ? 'Razorpay (historical)' : paymentMethodLabel(order.paymentMethod)}</strong></div>
          <div className="summary-line"><span>Payment status</span><strong>{readable(order.paymentStatus)}</strong></div>
          <div className="summary-line"><span>Products</span><strong>{formatPrice(productSubtotal, order.currency)}</strong></div>
          {order.discountAmount > 0 && <div className="summary-line discount-line"><span>Discount{order.couponCode ? ` · ${order.couponCode}` : ''}</span><strong>−{formatPrice(order.discountAmount, order.currency)}</strong></div>}
          <div className="summary-line"><span>Delivery charge</span><strong>{formatPrice(order.shippingAmount, order.currency)}</strong></div>
          <div className="summary-line order-total-line"><span>{currentPricing ? 'Final payable amount' : 'Amount paid / recorded'}</span><strong>{formatPrice(order.totalAmount, order.currency)}</strong></div>
          <p className="order-tax-note">This billing summary is not a statutory GST tax invoice.</p>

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
    <OrderPrintDocument order={order} shipment={shipment} settings={settings} />
    <InvoicePrintDocument order={order} settings={settings} className="print-invoice-only" />
    </div>
  );
}
