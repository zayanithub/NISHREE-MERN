import { useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, Minus, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatPrice, productImage } from '../../utils/format';
import LowStockUrgencyBadge from '../LowStockUrgencyBadge';
import { CouponCodeBlock } from './OrderExperienceBlocks';

export default function CheckoutOrderSummary({
  cart,
  priceBreakdown,
  hasShippingState,
  shippingAddress,
  activeCoupon,
  couponOffers,
  couponOffersError,
  onValidateCoupon,
  onApplyCoupon,
  taxSettingsError,
  updatingItemId,
  onUpdateQuantity,
  onRemoveItem,
  submitting,
  hasShippingAddresses,
}) {
  const [itemsExpanded, setItemsExpanded] = useState(false);
  const visibleItems = itemsExpanded ? cart.items : cart.items.slice(0, 2);
  const hiddenItemCount = cart.items.length - visibleItems.length;
  const deliveryDestination = [shippingAddress?.city, shippingAddress?.state].filter(Boolean).join(', ');

  return (
    <aside className="checkout-summary" aria-labelledby="checkout-summary-title">
      <div className="checkout-summary-title-row">
        <div>
          <h2 id="checkout-summary-title">Order summary</h2>
          <p className="checkout-summary-intro">
            {cart.itemCount} {cart.itemCount === 1 ? 'piece' : 'pieces'} · Availability is checked when your order is placed.
          </p>
        </div>
        <span className="checkout-item-count">{cart.items.length} {cart.items.length === 1 ? 'style' : 'styles'}</span>
      </div>

      <ul className="checkout-items" aria-label="Items in your order" aria-busy={Boolean(updatingItemId)}>
        {visibleItems.map((item) => {
          const image = item.variant?.image?.url || productImage(item.product);
          const itemName = item.product?.name || 'Unavailable piece';
          const isUpdating = updatingItemId === String(item._id);

          return (
            <li className="checkout-item" key={item._id} aria-busy={isUpdating}>
              <div className="checkout-item-image">
                {image && <img src={image} alt="" loading="lazy" decoding="async" width="74" height="90" />}
              </div>
              <div className="checkout-item-copy">
                <strong>{itemName}</strong>
                {item.variant?.name && <small>{item.variant.name}</small>}
                <LowStockUrgencyBadge availableQuantity={item.availableQuantity} />
                <div className="checkout-item-controls">
                  <div className="quantity-control checkout-quantity-control" role="group" aria-label={`Quantity for ${itemName}`}>
                    <button
                      type="button"
                      disabled={Boolean(updatingItemId) || item.quantity <= 1}
                      onClick={() => onUpdateQuantity(item, item.quantity - 1)}
                      aria-label={`Decrease quantity of ${itemName}`}
                    >
                      <Minus size={13} aria-hidden="true" />
                    </button>
                    <span aria-live="polite">{item.quantity}</span>
                    <button
                      type="button"
                      disabled={Boolean(updatingItemId) || item.quantity >= 20 || item.quantity >= item.availableQuantity}
                      onClick={() => onUpdateQuantity(item, item.quantity + 1)}
                      aria-label={`Increase quantity of ${itemName}`}
                    >
                      <Plus size={13} aria-hidden="true" />
                    </button>
                  </div>
                  <button
                    className="checkout-remove-item"
                    type="button"
                    disabled={Boolean(updatingItemId)}
                    onClick={() => onRemoveItem(item)}
                    aria-label={`Remove ${itemName} from your order`}
                  >
                    <Trash2 size={12} aria-hidden="true" />
                    Remove
                  </button>
                </div>
              </div>
              <div className="checkout-item-price">
                <strong>{formatPrice(item.lineTotal, item.product?.currency)}</strong>
                <small>{formatPrice(item.unitPrice, item.product?.currency)} each</small>
              </div>
            </li>
          );
        })}
      </ul>

      {cart.items.length > 2 && (
        <button
          className="checkout-items-toggle"
          type="button"
          aria-expanded={itemsExpanded}
          onClick={() => setItemsExpanded((expanded) => !expanded)}
        >
          {itemsExpanded
            ? 'Show fewer styles'
            : `Show ${hiddenItemCount} more ${hiddenItemCount === 1 ? 'style' : 'styles'}`}
          <ChevronDown size={15} aria-hidden="true" />
        </button>
      )}

      <CouponCodeBlock
        subtotal={cart.subtotal}
        shipping={priceBreakdown.shipping}
        coupons={couponOffers}
        currency="INR"
        onValidate={onValidateCoupon}
        onApply={onApplyCoupon}
        appliedCoupon={activeCoupon}
        offersError={couponOffersError}
      />

      <section className="checkout-price-details" aria-label="Price details">
        <div className="checkout-price-heading">
          <strong>Price details</strong>
          <span>INR</span>
        </div>
        <div className="summary-line">
          <span className="checkout-price-copy">
            <span>Products</span>
          </span>
          <strong>{formatPrice(cart.subtotal)}</strong>
        </div>
        {activeCoupon && (
          <div className="summary-line discount-line">
            <span className="checkout-price-copy">
              <span>Coupon · {activeCoupon.code}</span>
              <small>Applied to eligible products</small>
            </span>
            <strong>−{formatPrice(activeCoupon.discountAmount)}</strong>
          </div>
        )}
        <div className="summary-line">
          <span className="checkout-price-copy">
            <span>Delivery charge</span>
            <small>
              {hasShippingState
                ? `To ${deliveryDestination}`
                : 'Estimate · choose an address to update'}
            </small>
          </span>
          <strong>{formatPrice(priceBreakdown.shipping)}</strong>
        </div>
      </section>

      {taxSettingsError && (
        <p className="summary-alert" role="status">
          Delivery settings could not be refreshed; default delivery charges are shown. {taxSettingsError}
        </p>
      )}
      {!cart.canCheckout && (
        <p className="summary-alert" role="alert">One or more items need your attention before checkout.</p>
      )}

      <div className="summary-line checkout-total">
        <span>Final payable amount</span>
        <strong>{formatPrice(priceBreakdown.total)}</strong>
      </div>
      <button
        className="button button-primary checkout-submit"
        type="submit"
        disabled={submitting || Boolean(updatingItemId) || !cart.canCheckout || !hasShippingAddresses}
        aria-busy={submitting || Boolean(updatingItemId)}
      >
        {submitting ? 'Preparing secure checkout…' : 'Place order'}
        <ArrowRight size={16} aria-hidden="true" />
      </button>
      <p className="secure-note"><ShieldCheck size={14} aria-hidden="true" /> Payment is only marked successful after server verification.</p>
      <Link className="text-link summary-back" to="/bag"><ArrowLeft size={14} aria-hidden="true" /> Return to your bag</Link>
    </aside>
  );
}
