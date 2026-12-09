import { formatDate, formatPrice } from '../utils/format';
import { PrintableBrandFooter, PrintableBrandHeader } from './PrintableBranding';
import './PrintableDocuments.css';

const readAddress = (address = {}) => [
  address.fullName,
  address.addressLine1,
  address.addressLine2,
  address.landmark,
  [address.city, address.state, address.postalCode].filter(Boolean).join(', '),
  address.country,
  address.phone,
].filter(Boolean);

export default function InvoicePrintDocument({ order, settings = {}, className = '' }) {
  if (!order) return null;

  const seller = order.sellerDetails || {};
  const storeName = seller.storeName || settings.storeName || 'Nishree Attire';
  const sellerAddress = seller.address || settings.businessAddress || settings.address || '';
  const sellerGstin = seller.gstin || settings.gstin || '';
  const supportEmail = settings.supportEmail || '';
  const supportPhone = settings.supportPhone || '';
  const billingAddress = order.billingAddress || order.shippingAddress || {};
  const productSubtotal = Math.max(0, Number(order.subtotal || 0));
  const discount = Math.max(0, Number(order.discountAmount || 0));
  const productAfterDiscount = Math.max(0, productSubtotal - discount);
  const delivery = Number(order.shippingAmount || 0);
  const currentPricing = Math.abs(Number(order.totalAmount || 0) - (productAfterDiscount + delivery)) < 0.02;
  const documentTitle = 'ORDER BILLING SUMMARY';
  const currency = order.currency || 'INR';
  const date = order.createdAt ? formatDate(order.createdAt) : '—';

  return (
    <section className={`invoice-print-document ${className}`} aria-hidden="true">
      <PrintableBrandHeader
        storeName={storeName}
        address={sellerAddress}
        gstin={sellerGstin}
        supportEmail={supportEmail}
        supportPhone={supportPhone}
      />
      <div className="print-document-title">
        <div className="print-document-title-label">
          <span>Customer finance record</span>
          <strong>{documentTitle}</strong>
        </div>
        <div>
          <strong>{order.invoiceNumber || order.orderNumber || 'Order'}</strong>
          {order.invoiceNumber && order.orderNumber && order.invoiceNumber !== order.orderNumber && (
            <small>Order {order.orderNumber}</small>
          )}
          <small>Placed {date}</small>
        </div>
      </div>

      <div className="print-document-parties">
        <section>
          <h2>Bill to</h2>
          {readAddress(billingAddress).map((line, index) => <span key={`bill-${index}`}>{line}</span>)}
          {order.customerEmail && <span>{order.customerEmail}</span>}
        </section>
        <section>
          <h2>Ship to</h2>
          {readAddress(order.shippingAddress || {}).map((line, index) => <span key={`ship-${index}`}>{line}</span>)}
        </section>
      </div>

      <table className="print-document-items">
        <thead>
          <tr>
            <th>Product / HSN</th>
            <th>Qty</th>
            <th>Unit price</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          {(order.items || []).map((item, index) => (
            <tr key={item._id || `${item.productName || 'item'}-${index}`}>
              <td>
                <strong>{item.productName || item.name || 'Product'}</strong>
                {item.variantName && <small>{item.variantName}</small>}
                {(item.sku || item.productSku) && <small>SKU {item.sku || item.productSku}</small>}
                {item.hsnCode && <small>HSN {item.hsnCode}</small>}
              </td>
              <td>{item.quantity || 0}</td>
              <td>{formatPrice(item.unitPrice, currency)}</td>
              <td>{formatPrice(item.lineTotal ?? Number(item.unitPrice || 0) * Number(item.quantity || 0), currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="print-document-totals">
        <div className="print-document-total-row"><span>Products</span><strong>{formatPrice(productSubtotal, currency)}</strong></div>
        {discount > 0 && <div className="print-document-total-row"><span>Discount{order.couponCode ? ` · ${order.couponCode}` : ''}</span><strong>−{formatPrice(discount, currency)}</strong></div>}
        <div className="print-document-total-row"><span>Delivery charge</span><strong>{formatPrice(delivery, currency)}</strong></div>
        <div className="print-document-grand-total">
          <span>{currentPricing ? 'Final payable amount' : 'Amount paid / recorded'}</span>
          <strong>{formatPrice(order.totalAmount, currency)}</strong>
        </div>
      </div>

      {!currentPricing && <p className="print-document-legacy-note">This receipt reflects the recorded amount for this order.</p>}
      <p className="print-document-legal-note">This billing summary is not a statutory GST tax invoice.</p>
      <div className="print-document-payment">
        <h2>Payment record</h2>
        <div>
          <span><small>Method</small><strong>{String(order.paymentMethod || '—').replaceAll('_', ' ')}</strong></span>
          <span><small>Status</small><strong>{String(order.paymentStatus || 'pending').replaceAll('_', ' ')}</strong></span>
          <span><small>Transaction reference</small><strong>{order.paymentDetails?.transactionId || 'Not recorded'}</strong></span>
          <span><small>Paid on</small><strong>{order.paymentDetails?.paidAt ? formatDate(order.paymentDetails.paidAt) : 'Not recorded'}</strong></span>
        </div>
      </div>
      <PrintableBrandFooter storeName={storeName} supportEmail={supportEmail} supportPhone={supportPhone} />
    </section>
  );
}
