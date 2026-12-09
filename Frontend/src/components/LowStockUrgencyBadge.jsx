import './LowStockUrgencyBadge.css';

const LOW_STOCK_THRESHOLD = 10;

export default function LowStockUrgencyBadge({ availableQuantity }) {
  const quantity = Number(availableQuantity);
  if (!Number.isInteger(quantity) || quantity <= 0 || quantity >= LOW_STOCK_THRESHOLD) {
    return null;
  }

  return (
    <span className="low-stock-urgency-badge" role="status">
      <span className="low-stock-urgency-badge__marker" aria-hidden="true" />
      Only <strong>{quantity}</strong> left in stock
    </span>
  );
}
