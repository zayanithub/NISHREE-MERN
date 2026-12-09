import { formatDate, formatPrice } from '../utils/format';
import { PrintableBrandFooter, PrintableBrandHeader } from './PrintableBranding';
import './PrintableDocuments.css';

const addressLines = (address = {}) => [
  address.fullName,
  address.addressLine1,
  address.addressLine2,
  address.landmark,
  [address.city, address.state, address.postalCode].filter(Boolean).join(', '),
  address.country,
  address.phone,
].filter(Boolean);

const readable = (value) => String(value || 'Not recorded').replaceAll('_', ' ');
const Detail = ({ label, value }) => (
  <div className="order-print-detail">
    <small>{label}</small>
    <strong>{value || 'Not recorded'}</strong>
  </div>
);

export default function OrderPrintDocument({ order, shipment, settings = {} }) {
  if (!order) return null;

  const currency = order.currency || 'INR';
  const billingAddress = order.billingAddress || {};
  const shippingAddress = order.shippingAddress || {};
  const productSubtotal = Math.max(0, Number(order.subtotal || 0));
  const discount = Math.max(0, Number(order.discountAmount || 0));
  const delivery = Number(order.shippingAmount || 0);
  const currentPricing = Math.abs(Number(order.totalAmount || 0) - (Math.max(0, productSubtotal - discount) + delivery)) < 0.02;
  const paymentMethod = order.paymentMethod === 'razorpay'
    ? 'Razorpay (historical)'
    : readable(order.paymentMethod);

  return (
    <article className="order-print-document order-print-only" aria-hidden="true">
      <PrintableBrandHeader
        storeName={settings.storeName}
        address={settings.businessAddress || settings.address}
        supportEmail={settings.supportEmail}
        supportPhone={settings.supportPhone}
      />
      <header className="order-print-heading">
        <div>
          <span>Customer order record</span>
          <h1>Order summary</h1>
        </div>
        <div className="order-print-reference">
          <strong>{order.orderNumber || 'Order reference unavailable'}</strong>
          <span>Placed {formatDate(order.createdAt)}</span>
        </div>
      </header>

      <section className="order-print-status-row" aria-label="Order and payment status">
        <Detail label="Order status" value={readable(order.orderStatus)} />
        <Detail label="Payment status" value={readable(order.paymentStatus)} />
        <Detail label="Payment method" value={paymentMethod} />
      </section>

      <section className="order-print-parties">
        <div>
          <h2>Customer and billing</h2>
          <strong>{order.customerName || billingAddress.fullName || 'Customer'}</strong>
          {order.customerEmail && <span>{order.customerEmail}</span>}
          {addressLines(billingAddress).map((line, index) => <span key={`bill-${index}`}>{line}</span>)}
        </div>
        <div>
          <h2>Delivery details</h2>
          {addressLines(shippingAddress).map((line, index) => <span key={`ship-${index}`}>{line}</span>)}
          {shipment?.carrier && <span>Courier · {shipment.carrier}</span>}
          {shipment?.trackingNumber && <span>Tracking · {shipment.trackingNumber}</span>}
        </div>
      </section>

      <table className="order-print-items">
        <thead>
          <tr>
            <th>Item and selected option</th>
            <th>SKU</th>
            <th>Qty</th>
            <th>Unit price</th>
            <th>Line total</th>
          </tr>
        </thead>
        <tbody>
          {(order.items || []).map((item, index) => (
            <tr key={item._id || `${item.productName || 'item'}-${index}`}>
              <td>
                <strong>{item.productName || item.name || 'Product'}</strong>
                {item.variantName && <small>{item.variantName}</small>}
                {item.hsnCode && <small>HSN {item.hsnCode}</small>}
              </td>
              <td>{item.sku || '—'}</td>
              <td>{item.quantity || 0}</td>
              <td>{formatPrice(item.unitPrice, currency)}</td>
              <td>{formatPrice(item.lineTotal ?? Number(item.unitPrice || 0) * Number(item.quantity || 0), currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="order-print-bottom">
        <section className="order-print-payment">
          <h2>Payment record</h2>
          <Detail label="Transaction reference" value={order.paymentDetails?.transactionId} />
          <Detail label="Payment date" value={order.paymentDetails?.paidAt ? formatDate(order.paymentDetails.paidAt) : ''} />
        </section>
        <section className="order-print-totals" aria-label="Order totals">
          <div><span>Products</span><strong>{formatPrice(productSubtotal, currency)}</strong></div>
          {discount > 0 && <div><span>Discount{order.couponCode ? ` · ${order.couponCode}` : ''}</span><strong>−{formatPrice(discount, currency)}</strong></div>}
          <div><span>Delivery charge</span><strong>{formatPrice(delivery, currency)}</strong></div>
          <div className="order-print-grand-total">
            <span>{currentPricing ? 'Final payable amount' : 'Amount paid / recorded'}</span>
            <strong>{formatPrice(order.totalAmount, currency)}</strong>
          </div>
        </section>
      </div>
      <PrintableBrandFooter
        storeName={settings.storeName}
        supportEmail={settings.supportEmail}
        supportPhone={settings.supportPhone}
        note={`Order summary · ${order.orderNumber || 'Order'}`}
      />
    </article>
  );
}
