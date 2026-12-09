import { formatPrice } from '../utils/format';
import { PrintableBrandFooter, PrintableBrandHeader } from './PrintableBranding';
import './PrintableDocuments.css';

const title = (value = '') => String(value).replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
const date = (value) => value ? new Date(value).toLocaleDateString('en-IN') : '—';
const Field = ({ label, children }) => children ? <div className="aftercare-print-field"><small>{label}</small><strong>{children}</strong></div> : null;
const Panel = ({ title: panelTitle, children }) => <section className="aftercare-print-panel"><h2>{panelTitle}</h2><div className="aftercare-print-fields">{children}</div></section>;

export default function AftercarePrintDocument({ record, type, settings = {} }) {
  if (!record || !type) return null;

  const reference = type === 'returns'
    ? record.returnNumber
    : type === 'exchanges'
      ? record.exchangeNumber
      : record.refundNumber;
  const storeName = settings.storeName || 'Nishree Attire';
  const address = settings.businessAddress || settings.address || '';
  const statusLabel = title(record.status);
  const gatewayReference = record.phonepeRefundId
    || record.phonepeMerchantRefundId
    || record.razorpayRefundId
    || record.manualPayoutReference;

  return (
    <article className={`aftercare-print-document is-${type}`} aria-hidden="true">
      <PrintableBrandHeader
        storeName={storeName}
        address={address}
        supportEmail={settings.supportEmail}
        supportPhone={settings.supportPhone}
      />
      <header className="aftercare-print-heading">
        <div>
          <span>Customer care document</span>
          <h1>{type === 'returns' ? 'Return Authorization' : type === 'exchanges' ? 'Exchange Note' : 'Refund Record'}</h1>
        </div>
        <div className="aftercare-print-reference">
          <strong>{reference || 'Reference unavailable'}</strong>
          <span>{date(record.createdAt || record.requestedAt)}</span>
          <span className={`aftercare-print-status is-${record.status}`}>{statusLabel}</span>
        </div>
      </header>

      {type === 'returns' && <>
        <Panel title="Customer and order">
          <Field label="Customer">{record.user?.name || record.user?.email}</Field>
          {record.user?.name && <Field label="Email">{record.user.email}</Field>}
          <Field label="Order">{record.order?.orderNumber}</Field>
          <Field label="Requested on">{date(record.requestedAt || record.createdAt)}</Field>
        </Panel>
        <Panel title="Return item">
          <Field label="Product">{record.productName || record.product?.name}</Field>
          <Field label="SKU">{record.sku}</Field>
          <Field label="Quantity">{record.quantity}</Field>
          <Field label="Return reason">{title(record.reason)}</Field>
          <Field label="Additional details">{record.reasonDetails}</Field>
        </Panel>
        <Panel title="Collection and inspection">
          <Field label="Pickup carrier">{record.pickupCarrier}</Field>
          <Field label="Pickup tracking">{record.pickupTrackingNumber}</Field>
          <Field label="Inspection">{record.inspectionNotes}</Field>
          <Field label="Rejection reason">{record.rejectionReason}</Field>
        </Panel>
      </>}
      {type === 'exchanges' && <>
        <Panel title="Customer and order">
          <Field label="Customer">{record.user?.name || record.user?.email}</Field>
          {record.user?.name && <Field label="Email">{record.user.email}</Field>}
          <Field label="Order">{record.order?.orderNumber}</Field>
          <Field label="Requested on">{date(record.requestedAt || record.createdAt)}</Field>
        </Panel>
        <section className="aftercare-print-comparison" aria-label="Returned and replacement items">
          <article>
            <span>Returned item</span>
            <strong>{record.originalProductName || 'Not recorded'}</strong>
            <small>SKU · {record.originalSku || 'Not recorded'}</small>
          </article>
          <span className="aftercare-print-comparison-arrow" aria-hidden="true">→</span>
          <article>
            <span>Replacement item</span>
            <strong>{record.requestedProductName || record.requestedProduct?.name || 'Replacement variant'}</strong>
            <small>SKU · {record.requestedSku || 'Not recorded'}</small>
          </article>
        </section>
        <Panel title="Exchange and shipment details">
          <Field label="Quantity">{record.quantity}</Field>
          <Field label="Exchange reason">{title(record.reason)}</Field>
          <Field label="Additional details">{record.reasonDetails}</Field>
          {Number(record.priceDifference) !== 0 && <Field label={Number(record.priceDifference) > 0 ? 'Additional amount' : 'Refund due'}>{formatPrice(Math.abs(Number(record.priceDifference)), record.order?.currency || 'INR')}</Field>}
          {record.priceDifferenceStatus && record.priceDifferenceStatus !== 'not_applicable' && <Field label="Settlement status">{title(record.priceDifferenceStatus)}</Field>}
          <Field label="Settlement reference">{record.priceDifferenceReference}</Field>
          <Field label="Original pickup">{[record.originalPickupCarrier, record.originalPickupTrackingNumber].filter(Boolean).join(' · ')}</Field>
          <Field label="Replacement shipment">{[record.replacementCarrier, record.replacementTrackingNumber].filter(Boolean).join(' · ')}</Field>
          <Field label="Inspection">{record.inspectionNotes}</Field>
          <Field label="Rejection reason">{record.rejectionReason}</Field>
        </Panel>
      </>}
      {type === 'refunds' && <>
        <Panel title="Customer and order">
          <Field label="Customer">{record.user?.name || record.user?.email}</Field>
          {record.user?.name && <Field label="Email">{record.user.email}</Field>}
          <Field label="Order">{record.order?.orderNumber}</Field>
          <Field label="Requested on">{date(record.requestedAt || record.createdAt)}</Field>
        </Panel>
        <section className="aftercare-print-refund-summary">
          <span>{title(record.refundType)} refund</span>
          <strong>{formatPrice(record.amount, record.currency || 'INR')}</strong>
          <small>{record.status === 'processed' ? `Processed ${date(record.processedAt)}` : `Current status: ${statusLabel}`}</small>
        </section>
        <Panel title="Refund details">
          <Field label="Refund method">{record.refundMethod === 'manual' ? 'Manual payout' : 'Original payment'}</Field>
          <Field label="Reason">{title(record.reason)}</Field>
          <Field label="Reason details">{record.reasonDetails}</Field>
          <Field label="Original payment reference">
            {record.payment?.phonepeTransactionId || record.payment?.razorpayPaymentId || record.payment?.phonepeMerchantOrderId}
          </Field>
          <Field label="Refund transaction / payout reference">{gatewayReference}</Field>
          <Field label="Rejection reason">{record.rejectionReason}</Field>
          <Field label="Failure reason">{record.failureReason}</Field>
        </Panel>
      </>}

      {type === 'refunds' && record.status !== 'processed' && (
        <p className="aftercare-print-status-note">This refund is {statusLabel.toLowerCase()}. It is not confirmed as completed.</p>
      )}
      <PrintableBrandFooter
        storeName={storeName}
        supportEmail={settings.supportEmail}
        supportPhone={settings.supportPhone}
        note="Keep this document with the related order records."
      />
    </article>
  );
}
