import { useId, useState } from 'react';
import { ArrowDownToLine, ChevronDown, CircleHelp, MapPin, Package, RefreshCw, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { normalizeApiError } from '../api/client';
import { useCart } from '../cart/useCart';
import { useStoreSettings } from '../settings/useStoreSettings';
import { formatDate, formatPrice } from '../utils/format';
import { downloadInvoicePdf } from '../utils/orderDocuments';
import ResponsiveImage from './ResponsiveImage';
import './CustomerOrdersTable.css';

const readable = (value = '') => String(value).replaceAll('_', ' ');
const titleCase = (value = '') => readable(value).replace(/\b\w/g, (letter) => letter.toUpperCase());

const paymentTone = (value = '') => {
  const status = String(value).toLowerCase().replaceAll('_', ' ');
  if (status.includes('refund')) return 'is-info';
  if (['paid', 'success', 'successful', 'complete', 'completed'].some((part) => status.includes(part))) return 'is-success';
  if (status.includes('authoriz')) return 'is-info';
  if (['fail', 'declin', 'cancel'].some((part) => status.includes(part))) return 'is-error';
  return 'is-warning';
};

const deliveryTone = (value = '') => {
  const status = String(value).toLowerCase().replaceAll('_', ' ');
  if (['cancel', 'fail', 'reject'].some((part) => status.includes(part))) return 'is-error';
  if (['deliver', 'complete'].some((part) => status.includes(part))) return 'is-success';
  if (['ship', 'transit', 'out for delivery'].some((part) => status.includes(part))) return 'is-info';
  if (status.includes('process') || status.includes('confirm') || status.includes('return')) return 'is-processing';
  return 'is-warning';
};

const deliveryLabel = (order) => {
  const status = order.shipmentStatus || order.orderStatus || 'pending';
  return status === 'pending_payment' ? 'Awaiting payment' : titleCase(status);
};

const progressSteps = ['Placed', 'Confirmed', 'Preparing', 'Shipped', 'Delivered'];
const progressRanks = {
  pending: 0,
  pending_payment: 0,
  confirmed: 1,
  processing: 2,
  ready_to_ship: 2,
  shipped: 3,
  in_transit: 3,
  out_for_delivery: 3,
  delivered: 4,
};
const exceptionStatuses = new Set(['cancelled', 'delivery_failed', 'return_requested', 'returned', 'returned_to_sender']);

const getProgress = (order) => {
  const deliveryStatus = String(order.shipmentStatus || '').toLowerCase();
  const orderStatus = String(order.orderStatus || '').toLowerCase();
  const status = deliveryStatus || orderStatus || 'pending_payment';
  if (exceptionStatuses.has(status) || exceptionStatuses.has(orderStatus)) {
    return { exception: true, step: -1 };
  }
  return {
    exception: false,
    step: progressRanks[status] ?? progressRanks[orderStatus] ?? 0,
  };
};

const getAddressLines = (address = {}) => [
  address.fullName,
  address.addressLine1,
  address.addressLine2,
  address.landmark,
  [address.city, address.state, address.postalCode].filter(Boolean).join(', '),
  address.country,
  address.phone,
].filter(Boolean);

function OrderItemImage({ item }) {
  return (
    <span className="customer-order-item-image" data-image-error={!item.image ? 'true' : undefined}>
      {item.image && (
        <ResponsiveImage
          src={item.image}
          alt={item.productName || 'Saree from this order'}
          loading="lazy"
          decoding="async"
          width="54"
          height="68"
          sizes="54px"
          onError={(event) => {
            event.currentTarget.hidden = true;
            event.currentTarget.closest('.customer-order-item-image')?.setAttribute('data-image-error', 'true');
          }}
        />
      )}
      <Package className="customer-order-image-fallback" size={19} aria-hidden="true" />
    </span>
  );
}

function OrderDetails({ order, panelId, expanded, settings }) {
  const items = Array.isArray(order.items) ? order.items : [];
  const addressLines = getAddressLines(order.shippingAddress);
  const progress = getProgress(order);
  const shipping = Number(order.shippingAmount || 0);
  const discount = Number(order.discountAmount || 0);
  const codFee = Number(order.codFee || 0);

  return (
    <div
      id={panelId}
      className={`customer-order-details${expanded ? ' is-expanded' : ''}`}
      role="region"
      aria-label={`Details for order ${order.orderNumber}`}
      aria-hidden={!expanded}
      inert={!expanded}
      style={{ gridTemplateRows: expanded ? '1fr' : '0fr' }}
    >
      <div className="customer-order-details-clip">
        <div className="customer-order-details-grid">
          <section className="customer-order-items" aria-labelledby={`${panelId}-items`}>
            <div className="customer-order-details-heading">
              <h3 id={`${panelId}-items`}>Items in this order</h3>
              <span>{items.length} {items.length === 1 ? 'design' : 'designs'}</span>
            </div>
            <ul>
              {items.map((item, index) => {
                const quantity = Number(item.quantity || 0);
                const lineTotal = Number(item.lineTotal ?? (quantity * Number(item.unitPrice || 0)));
                return (
                  <li key={item._id || `${item.sku || item.productName}-${index}`}>
                    <OrderItemImage item={item} />
                    <span className="customer-order-line-copy">
                      <strong>{item.productName || 'Nishree saree'}</strong>
                      {item.variantName && <span>{item.variantName}</span>}
                      {item.sku && <span>SKU · {item.sku}</span>}
                    </span>
                    <span className="customer-order-line-quantity">{quantity} × {formatPrice(item.unitPrice, order.currency)}</span>
                    <strong className="customer-order-line-total">{formatPrice(lineTotal, order.currency)}</strong>
                  </li>
                );
              })}
            </ul>
          </section>

          <div className="customer-order-delivery">
            <section aria-labelledby={`${panelId}-progress`}>
              <div className="customer-order-details-heading">
                <h3 id={`${panelId}-progress`}>Delivery progress</h3>
                <span className={`customer-order-badge ${deliveryTone(order.shipmentStatus || order.orderStatus)}`}>
                  {deliveryLabel(order)}
                </span>
              </div>
              {progress.exception ? (
                <p className="customer-order-progress-note">
                  Your order status is {deliveryLabel(order).toLowerCase()}. Open the order details for the latest information.
                </p>
              ) : (
                <ol className="customer-order-progress">
                  {progressSteps.map((step, index) => (
                    <li
                      key={step}
                      className={index < progress.step ? 'is-complete' : index === progress.step ? 'is-current' : ''}
                      aria-current={index === progress.step ? 'step' : undefined}
                    >
                      <span className="customer-order-progress-marker" aria-hidden="true" />
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              )}
              {order.estimatedDeliveryAt && (
                <p className="customer-order-estimate">
                  Estimated delivery <time dateTime={order.estimatedDeliveryAt}>{formatDate(order.estimatedDeliveryAt)}</time>
                </p>
              )}
            </section>

            <section aria-labelledby={`${panelId}-address`}>
              <div className="customer-order-details-heading">
                <h3 id={`${panelId}-address`}>Delivering to</h3>
              </div>
              {addressLines.length ? (
                <address className="customer-order-address">
                  <MapPin size={16} aria-hidden="true" />
                  <span>{addressLines.map((line, index) => <span key={`${line}-${index}`}>{line}</span>)}</span>
                </address>
              ) : (
                <p className="customer-order-progress-note">Delivery address is available in the order details.</p>
              )}
            </section>

            <section aria-labelledby={`${panelId}-payment`}>
              <div className="customer-order-details-heading">
                <h3 id={`${panelId}-payment`}>Payment</h3>
              </div>
              <p className="customer-order-payment-copy">
                {titleCase(order.paymentMethod || 'Payment method unavailable')} · {titleCase(order.paymentStatus || 'pending')}
              </p>
            </section>

            <dl className="customer-order-totals">
              <div><dt>Products</dt><dd>{formatPrice(order.subtotal, order.currency)}</dd></div>
              {discount > 0 && <div><dt>Discount</dt><dd>−{formatPrice(discount, order.currency)}</dd></div>}
              <div><dt>Delivery charge</dt><dd>{shipping > 0 ? formatPrice(shipping, order.currency) : 'Free'}</dd></div>
              {codFee > 0 && <div><dt>Cash on delivery</dt><dd>{formatPrice(codFee, order.currency)}</dd></div>}
              {Number(order.platformFee || 0) > 0 && <div><dt>Service fee</dt><dd>{formatPrice(order.platformFee, order.currency)}</dd></div>}
              <div className="is-total"><dt>Order total</dt><dd>{formatPrice(order.totalAmount, order.currency)}</dd></div>
            </dl>
            <div className="customer-order-detail-actions">
              <Link to={`/account/orders/${order._id}`} className="customer-order-detail-link">
                <Truck size={15} aria-hidden="true" /> Tracking details
              </Link>
              <button type="button" className="customer-order-document-link" onClick={() => downloadInvoicePdf(order, settings)}>
                <ArrowDownToLine size={14} aria-hidden="true" /> Download invoice
              </button>
              <Link to={`/account/support?orderId=${order._id}&category=order_issue`} className="customer-order-document-link">
                <CircleHelp size={14} aria-hidden="true" /> Get help
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CustomerOrdersTable({ orders = [], referenceTime = 0 }) {
  const componentId = useId();
  const { addItem, setDrawerOpen } = useCart();
  const settings = useStoreSettings();
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [buyingOrderId, setBuyingOrderId] = useState('');
  const orderIds = orders.map((order) => String(order._id || order.orderNumber));
  const allExpanded = orderIds.length > 0 && orderIds.every((orderId) => expandedIds.has(orderId));

  const toggleOrder = (orderId) => {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(orderId)) next.delete(orderId);
      else next.add(orderId);
      return next;
    });
  };

  const buyAgain = async (order) => {
    const items = Array.isArray(order.items) ? order.items : [];
    const availableItems = items.map((item) => ({
      item,
      productId: item.product?._id || item.product,
      variantId: item.variant?._id || item.variantId?._id || item.variant || item.variantId,
    })).filter(({ productId }) => productId);

    if (!availableItems.length) {
      toast.error('These products are no longer available to add again.');
      return;
    }

    setBuyingOrderId(String(order._id));
    let addedCount = 0;
    let failedCount = items.length - availableItems.length;
    let firstError;
    for (const { item, productId, variantId } of availableItems) {
      try {
        await addItem(
          String(productId),
          Number(item.quantity) || 1,
          variantId ? String(variantId) : undefined,
          { openDrawer: false, notify: false },
        );
        addedCount += 1;
      } catch (error) {
        failedCount += 1;
        firstError ||= error;
      }
    }
    setBuyingOrderId('');

    if (addedCount) {
      setDrawerOpen(true);
      if (failedCount) {
        const reason = firstError
          ? normalizeApiError(firstError).message
          : 'Some products are no longer available.';
        toast.error(`${addedCount} ${addedCount === 1 ? 'piece was' : 'pieces were'} added; ${failedCount} could not be added. ${reason}`);
      } else {
        toast.success(`${addedCount} ${addedCount === 1 ? 'piece' : 'pieces'} added to your bag.`);
      }
    } else {
      toast.error(firstError
        ? normalizeApiError(firstError).message
        : 'These products are no longer available to add again.');
    }
  };

  const getReturnDetails = (order) => {
    if (!referenceTime || order.orderStatus !== 'delivered' || !order.deliveredAt) return null;
    const returnWindowDays = Number(settings.returnWindowDays || 0);
    const deadline = new Date(order.deliveredAt);
    if (!Number.isFinite(deadline.getTime()) || returnWindowDays <= 0) return null;
    deadline.setDate(deadline.getDate() + returnWindowDays);
    const remaining = deadline.getTime() - referenceTime;
    if (remaining <= 0) return null;
    return {
      daysRemaining: Math.ceil(remaining / (24 * 60 * 60 * 1000)),
    };
  };

  return (
    <section className="customer-orders-table" aria-labelledby={`${componentId}-title`}>
      <div className="customer-orders-table-heading">
        <div>
          <h3 id={`${componentId}-title`}>Your orders</h3>
          <p>Order details, delivery updates, and next steps.</p>
        </div>
        <button
          className="customer-orders-expand-all"
          type="button"
          aria-pressed={allExpanded}
          onClick={() => setExpandedIds(allExpanded ? new Set() : new Set(orderIds))}
        >
          <ChevronDown size={15} aria-hidden="true" />
          {allExpanded ? 'Collapse all' : 'Expand all'}
        </button>
      </div>

      <div className="customer-order-list">
        {orders.map((order) => {
          const orderId = String(order._id || order.orderNumber);
          const isExpanded = expandedIds.has(orderId);
          const panelId = `${componentId}-${orderId}-details`;
          const items = Array.isArray(order.items) ? order.items : [];
          const firstItem = items[0];
          const itemCount = items.reduce((total, item) => total + Number(item.quantity || 0), 0);
          const deliveryStatus = order.shipmentStatus || order.orderStatus;
          const deliveryStatusLabel = deliveryLabel(order);
          const returnDetails = getReturnDetails(order);
          const deliveryCopy = order.estimatedDeliveryAt
            ? `Estimated delivery ${formatDate(order.estimatedDeliveryAt)}`
            : order.orderStatus === 'delivered'
              ? `Delivered ${formatDate(order.deliveredAt)}`
              : ['pending_payment', 'confirmed', 'processing', 'shipped'].includes(order.orderStatus)
                ? 'We’ll share another update as your order moves.'
                : deliveryStatusLabel;

          return (
            <article className={`customer-order-record${isExpanded ? ' is-expanded' : ''}`} key={orderId}>
              <div className="customer-order-meta">
                <span><small>Order</small><Link to={`/account/orders/${order._id}`} className="customer-order-number">{order.orderNumber}</Link></span>
                <span><small>Placed</small><time dateTime={order.createdAt}>{formatDate(order.createdAt)}</time></span>
                <span><small>Total</small><strong>{formatPrice(order.totalAmount, order.currency)}</strong></span>
                <span className={`customer-order-badge ${deliveryTone(deliveryStatus)}`}>{deliveryStatusLabel}</span>
              </div>

              <div className="customer-order-row">
                <div className="customer-order-image-stack" aria-hidden="true">
                  {items.slice(0, 3).map((item, index) => (
                    <OrderItemImage item={{ ...item, productName: '' }} key={item._id || `${item.sku || item.productName}-${index}`} />
                  ))}
                  {items.length > 3 && <span className="customer-order-image-more">+{items.length - 3}</span>}
                </div>
                <div className="customer-order-content-copy">
                  <strong>{firstItem?.productName || 'Nishree order'}</strong>
                  {firstItem?.variantName && <span>{firstItem.variantName}</span>}
                  <span>{itemCount} {itemCount === 1 ? 'piece' : 'pieces'} · {items.length} {items.length === 1 ? 'design' : 'designs'}</span>
                </div>

                <div className="customer-order-actions">
                  {order.orderStatus !== 'delivered' && (
                    <Link to={`/account/orders/${order._id}`} className="customer-order-action customer-order-track">
                      <Truck size={14} aria-hidden="true" /> Track package
                    </Link>
                  )}
                  {returnDetails && (
                    <Link to={`/account/returns?orderId=${order._id}`} className="customer-order-action">
                      <RefreshCw size={14} aria-hidden="true" /> Return items
                    </Link>
                  )}
                  <button
                    type="button"
                    className="customer-order-action"
                    onClick={() => void buyAgain(order)}
                    disabled={buyingOrderId === orderId}
                  >
                    <Package size={14} aria-hidden="true" /> {buyingOrderId === orderId ? 'Adding…' : 'Buy again'}
                  </button>
                  <button
                    className="customer-order-action customer-order-toggle"
                    type="button"
                    aria-label={`${isExpanded ? 'Hide' : 'Show'} details for order ${order.orderNumber}`}
                    aria-expanded={isExpanded}
                    aria-controls={panelId}
                    onClick={() => toggleOrder(orderId)}
                  >
                    Details <ChevronDown size={15} aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="customer-order-delivery-line">
                <span className="customer-order-delivery-copy"><Truck size={15} aria-hidden="true" />{deliveryCopy}</span>
                <span className="customer-order-delivery-notes">
                  <span className={`customer-order-badge ${paymentTone(order.paymentStatus)}`}>
                    {titleCase(order.paymentStatus || 'pending')}
                  </span>
                  {returnDetails && <span className="customer-order-return-countdown">Return window · {returnDetails.daysRemaining} {returnDetails.daysRemaining === 1 ? 'day' : 'days'} left</span>}
                </span>
              </div>

              <OrderDetails order={order} panelId={panelId} expanded={isExpanded} settings={settings} />
            </article>
          );
        })}
      </div>
    </section>
  );
}
