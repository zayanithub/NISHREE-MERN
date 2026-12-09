import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { toast } from 'sonner';
import { normalizeApiError } from '../api/client';
import { useAuth } from '../auth/useAuth';
import { useCart } from '../cart/useCart';
import { ErrorState, LoadingState } from '../components/States';
import LowStockUrgencyBadge from '../components/LowStockUrgencyBadge';
import { formatPrice, productImage } from '../utils/format';
import './CartPage.css';

export default function CartPage() {
  const { user } = useAuth();
  const { cart, loading, error, updateQuantity, removeItem, refresh } = useCart();
  const [busyItem, setBusyItem] = useState('');
  const reduceMotion = useReducedMotion();

  const adjust = async (item, quantity) => {
    setBusyItem(item._id);
    try {
      if (quantity < 1) await removeItem(item._id);
      else await updateQuantity(item._id, Math.min(20, quantity));
    } catch (error) { toast.error(normalizeApiError(error).message); }
    finally { setBusyItem(''); }
  };

  const hasItems = !loading && Boolean(cart?.items?.length);

  return (
    <section className="shopping-bag-page" aria-labelledby="shopping-bag-title">
      <header className="bag-page-intro">
        <div className="bag-intro-row">
          <Link className="bag-back-link" to="/shop"><ArrowLeft size={15} aria-hidden="true" /> Continue browsing</Link>
          {hasItems && (
            <span className="bag-count-pill">
              <ShoppingBag size={15} aria-hidden="true" />
              {cart.itemCount} {cart.itemCount === 1 ? 'piece' : 'pieces'}
            </span>
          )}
        </div>
        <div className="bag-title-copy">
          <h1 id="shopping-bag-title">Your bag</h1>
          <p>Take one last look at the sarees you’ve chosen.</p>
        </div>
      </header>

      {loading ? (
        <div className="bag-state-area bag-loading-state">
          <LoadingState label="Opening your bag…" />
        </div>
      ) : error ? (
        <div className="bag-state-area bag-error-state">
          <ErrorState message={error} onRetry={refresh} />
        </div>
      ) : !hasItems ? (
        <div className="bag-empty-state">
          <div className="bag-empty-content">
            <span className="bag-empty-mark" aria-hidden="true"><ShoppingBag size={25} strokeWidth={1.4} /></span>
            <h2>Your next favourite is waiting.</h2>
            <p>Explore the collection and find a piece that feels like yours.</p>
            <Link to="/shop" className="bag-primary-action">
              Explore sarees <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      ) : (
        <div className="bag-filled-layout">
          <section className="bag-item-list" aria-label="Selected pieces">
            <AnimatePresence initial={false}>
              {cart.items.map((item) => {
                const image = item.variant?.image?.url || productImage(item.product);
                const productPath = item.product?.slug ? `/products/${item.product.slug}` : '/shop';
                const isBusy = busyItem === item._id;

                return (
                  <motion.article
                    className={`bag-item${item.isAvailable ? '' : ' is-unavailable'}`}
                    key={item._id}
                    aria-busy={isBusy}
                    layout={!reduceMotion}
                    initial={reduceMotion ? false : { opacity: 0, y: 14, filter: 'blur(6px)' }}
                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                    exit={reduceMotion ? undefined : { opacity: 0, x: 16, filter: 'blur(6px)' }}
                    transition={{ duration: 0.28, ease: 'easeOut', layout: { type: 'spring', stiffness: 280, damping: 28 } }}
                  >
                  <Link to={productPath} className="bag-item-image" aria-label={item.product?.name || 'View saree'}>
                    {image
                      ? <img src={image} alt={item.product?.name || 'Saree'} loading="lazy" decoding="async" width="180" height="220" />
                      : <ShoppingBag size={27} strokeWidth={1.3} aria-hidden="true" />}
                  </Link>

                  <div className="bag-item-copy">
                    {item.product?.category?.name && <span className="bag-item-category">{item.product.category.name}</span>}
                    <Link to={productPath} className="bag-item-name">{item.product?.name || 'Unavailable piece'}</Link>
                    {item.variant?.name && <span className="bag-item-variant">Variant · {item.variant.name}</span>}
                    {item.variant?.color && <span className="bag-item-variant">Colour · {item.variant.color}</span>}
                    <span className="bag-item-unit-price">Unit price · {formatPrice(item.unitPrice, item.product?.currency)}</span>
                    <LowStockUrgencyBadge availableQuantity={item.availableQuantity} />
                    {!item.isAvailable && (
                      <p className="bag-availability-error">
                        This quantity is no longer available. Update it or remove the piece to continue.
                      </p>
                    )}
                    <div className="bag-item-actions">
                      <div className="bag-quantity-control" role="group" aria-label={`Quantity for ${item.product?.name || 'item'}`} aria-busy={isBusy}>
                        <button
                          type="button"
                          disabled={item.quantity <= 1 || isBusy}
                          onClick={() => adjust(item, item.quantity - 1)}
                          aria-label={`Decrease quantity of ${item.product?.name || 'item'}`}
                        >
                          <Minus size={15} aria-hidden="true" />
                        </button>
                        <span aria-live="polite">{item.quantity}</span>
                        <button
                          type="button"
                          disabled={item.quantity >= 20 || item.quantity >= item.availableQuantity || isBusy}
                          onClick={() => adjust(item, item.quantity + 1)}
                          aria-label={`Increase quantity of ${item.product?.name || 'item'}`}
                        >
                          <Plus size={15} aria-hidden="true" />
                        </button>
                      </div>
                      <button
                        type="button"
                        className="bag-remove-button"
                        disabled={isBusy}
                        onClick={() => adjust(item, 0)}
                        aria-label={`Remove ${item.product?.name || 'item'} from your bag`}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>

                  <div className="bag-item-total">
                    <span>Item subtotal</span>
                    <strong>{formatPrice(item.lineTotal, item.product?.currency)}</strong>
                  </div>
                  </motion.article>
                );
              })}
            </AnimatePresence>
          </section>

          <aside className="bag-order-summary" aria-labelledby="bag-summary-title">
            <h2 id="bag-summary-title">Order summary</h2>
            <div className="bag-summary-line">
              <span>Products <small>{cart.itemCount} {cart.itemCount === 1 ? 'piece' : 'pieces'}</small></span>
              <strong>{formatPrice(cart.subtotal)}</strong>
            </div>
            <p className="bag-summary-note">
              Delivery charges and eligible offers are calculated at checkout after you choose an address. You’ll see the full total before placing your order.
            </p>
            {!user && (
              <p className="bag-guest-note">
                <Link to="/login" state={{ from: '/checkout' }}>Sign in</Link> to continue. Your guest bag will be added to your account bag when you sign in.
              </p>
            )}
            {!cart.canCheckout && (
              <p className="bag-summary-alert">
                Please resolve the availability note beside each item before continuing.
              </p>
            )}
            <Link
              className={`bag-primary-action bag-checkout-action${cart.canCheckout ? '' : ' is-disabled'}`}
              to="/checkout"
              aria-disabled={!cart.canCheckout}
              onClick={(event) => { if (!cart.canCheckout) event.preventDefault(); }}
            >
              Proceed to Checkout <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link className="bag-continue-link" to="/shop">
              Continue Shopping <ArrowRight size={14} aria-hidden="true" />
            </Link>
            <button className="bag-refresh-button" type="button" onClick={refresh}>
              Refresh availability
            </button>
            <p className="bag-secure-note">Availability is checked again when you continue.</p>
          </aside>
        </div>
      )}
    </section>
  );
}
