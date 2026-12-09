import { useRef, useState } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, Heart, ShoppingBag, Zap } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../auth/useAuth';
import { useCart } from '../cart/useCart';
import { useWishlist } from '../wishlist/useWishlist';
import { formatPrice, productImage } from '../utils/format';
import { Reveal } from './Reveal';
import ResponsiveImage from './ResponsiveImage';
import './ProductCard.css';

gsap.registerPlugin(useGSAP);

export default function ProductCard({
  product,
  index = 0,
  className = '',
  priorityImage = false,
  quickAdd = false,
  revealDelay = Math.min(index * 0.04, 0.16),
}) {
  const [busyAction, setBusyAction] = useState('');
  const [quickAdded, setQuickAdded] = useState(false);
  const cardRef = useRef(null);
  const wishlistHeartRef = useRef(null);
  const { user } = useAuth();
  const { addItem, setDrawerOpen } = useCart();
  const { has, toggle } = useWishlist();
  const navigate = useNavigate();
  const location = useLocation();
  const reduceMotion = useReducedMotion();
  const image = productImage(product);
  const currentPrice = product.salePrice ?? product.basePrice;
  const isSaved = has(product._id);
  const isNewArrival = product.tags?.includes('new-arrival');
  const isFeatured = !isNewArrival && Boolean(product.isFeatured);
  const discountPercent = product.salePrice != null && product.salePrice < product.basePrice
    ? Math.round((1 - product.salePrice / product.basePrice) * 100)
    : 0;
  const availableQuantity = Number(product.availableQuantity || 0);
  const isAvailable = availableQuantity > 0;
  const isLowStock = isAvailable && availableQuantity < 10;

  useGSAP(() => {
    if (reduceMotion || !isSaved || !wishlistHeartRef.current) return undefined;
    gsap.fromTo(
      wishlistHeartRef.current,
      { scale: 0.68 },
      { scale: 1, duration: 0.32, ease: 'back.out(1.8)', overwrite: 'auto' },
    );
    return undefined;
  }, { scope: cardRef, dependencies: [isSaved, reduceMotion], revertOnUpdate: true });

  const save = async () => {
    if (!user) {
      navigate('/login', { state: { from: `${location.pathname}${location.search}` } });
      return;
    }
    try { await toggle(product._id); } catch { /* Wishlist provider reports the failed request. */ }
  };

  const purchase = async (goToCheckout = false) => {
    if (!isAvailable || busyAction) return;
    setBusyAction(goToCheckout ? 'checkout' : 'cart');
    try {
      await addItem(
        product._id,
        1,
        undefined,
        quickAdd && !goToCheckout ? { openDrawer: false, notify: false } : undefined,
      );
      if (quickAdd && !goToCheckout) setQuickAdded(true);
      if (goToCheckout) {
        setDrawerOpen(false);
        navigate('/checkout');
      }
    } catch (error) {
      const message = error.response?.data?.message || '';
      if (/variant|option/i.test(message)) {
        toast.info('Choose the available colour or blouse option first.');
        navigate(`/products/${product.slug}`);
      } else {
        toast.error(message || 'This piece could not be added to your bag.');
      }
    } finally { setBusyAction(''); }
  };

  return (
    <Reveal
      className={`product-card-reveal${className ? ` ${className}` : ''}`}
      variant="product"
      distance={12}
      duration={0.72}
      delay={revealDelay}
    >
      <motion.article
        ref={cardRef}
        className={`product-card product-card--premium${quickAdd ? ' product-card--quick-add' : ''}`}
        whileHover={reduceMotion ? undefined : { y: -4 }}
        whileTap={reduceMotion ? undefined : { scale: 0.995 }}
        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="product-card-image">
          <Link to={`/products/${product.slug}`} aria-label={`View ${product.name}`}>
            {image ? (
              <span className="product-card-image-primary">
                  <ResponsiveImage src={image} alt={product.imageAltText || product.name} loading={priorityImage ? 'eager' : 'lazy'} fetchPriority={priorityImage ? 'high' : 'auto'} decoding="async" width="700" height="875" sizes={quickAdd ? '(max-width: 760px) 72vw, (max-width: 1100px) 44vw, 25vw' : '(max-width: 600px) 50vw, (max-width: 1000px) 33vw, 25vw'} />
              </span>
            ) : <div className="image-placeholder" aria-label="Product image unavailable">N</div>}
          </Link>
          <div className="product-badges">
            {quickAdd && discountPercent > 0 && <span className="product-badge is-sale">−{discountPercent}%</span>}
            {isNewArrival && <span className="product-badge is-new-arrival">{quickAdd ? 'New' : 'Just in'}</span>}
            {isFeatured && !isNewArrival && <span className="product-badge is-suggestion">Nishree pick</span>}
          </div>
          <button
            type="button"
            className={`icon-button wishlist-toggle${isSaved ? ' is-saved' : ''}`}
            onClick={save}
            aria-label={isSaved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
            aria-pressed={isSaved}
          >
            <Heart
              ref={wishlistHeartRef}
              size={18}
              strokeWidth={1.8}
              fill={isSaved ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
          </button>
          {!isAvailable
            ? <span className="product-stock-badge" role="status">Out of stock</span>
            : availableQuantity <= 10 && (
              <span className={`product-stock-badge ${isLowStock ? 'is-low-stock' : 'is-in-stock'}`} role="status">
                {isLowStock ? `Only ${availableQuantity} left` : `${availableQuantity} in stock`}
              </span>
            )}
          {quickAdd && isAvailable && (
            <button
              type="button"
              className={`product-card-quick-add${quickAdded ? ' is-added' : ''}`}
              onClick={() => purchase()}
              disabled={Boolean(busyAction)}
              aria-busy={busyAction === 'cart'}
              aria-label={busyAction === 'cart' ? `Adding ${product.name} to your bag` : quickAdded ? `Add another ${product.name} to your bag` : `Quick add ${product.name}`}
            >
              {busyAction === 'cart'
                ? <span className="product-card-quick-add-spinner" aria-hidden="true" />
                : quickAdded && <Check size={15} aria-hidden="true" />}
              <span aria-live="polite">
                {busyAction === 'cart' ? 'Adding…' : quickAdded ? 'Added · add another' : 'Quick add'}
              </span>
            </button>
          )}
        </div>
        <div className="product-card-copy">
          <div className="product-card-title-content min-w-0">
            <Link to={`/products/${product.slug}`} className="product-name">{product.name}</Link>
            {product.color && (
              <span className="product-color">
                {product.color}{product.colorDetails ? ` · ${product.colorDetails}` : ''}
              </span>
            )}
            <span className="product-material">{product.material || product.category?.name || 'Nishree Attire'}</span>
          </div>
          <div className="product-prices">
            <span className="product-current-price">{formatPrice(currentPrice, product.currency)}</span>
            {product.salePrice != null && product.salePrice < product.basePrice && (
              <del>{formatPrice(product.basePrice, product.currency)}</del>
            )}
            {discountPercent > 0 && <span className="product-card-offer">{discountPercent}% off</span>}
          </div>
        </div>
        {product.reviewSummary?.reviewCount > 0 && (
          <p
            className="product-rating"
            aria-label={`${Number(product.reviewSummary.averageRating).toFixed(1)} out of 5 from ${product.reviewSummary.reviewCount} reviews`}
          >
            <span className="product-rating-value">
              <span aria-hidden="true">★</span>
              {Number(product.reviewSummary.averageRating).toFixed(1)}
            </span>
            <span>{product.reviewSummary.reviewCount} {product.reviewSummary.reviewCount === 1 ? 'review' : 'reviews'}</span>
          </p>
        )}
        {isAvailable && !quickAdd && <div className="product-card-actions">
          <button type="button" className="product-card-action" onClick={() => purchase()} disabled={Boolean(busyAction)} aria-busy={busyAction === 'cart'} aria-label={`Add ${product.name} to cart`}>
            <ShoppingBag size={15} aria-hidden="true" />
            <span className="product-card-action-label-full">
              {busyAction === 'cart' ? 'Adding…' : 'Add to bag'}
            </span>
            <span className="product-card-action-label-short" aria-hidden="true">
              {busyAction === 'cart' ? '…' : 'Add'}
            </span>
          </button>
          <button type="button" className="product-card-action is-buy-now" onClick={() => purchase(true)} disabled={Boolean(busyAction)} aria-busy={busyAction === 'checkout'} aria-label={`Buy ${product.name} now`} title="Buy now">
            <Zap size={15} aria-hidden="true" />
            <span className="product-card-action-label">
              <span className="product-card-action-label-full">
                {busyAction === 'checkout' ? 'Loading…' : 'Buy now'}
              </span>
              <span className="product-card-action-label-short" aria-hidden="true">Buy</span>
            </span>
          </button>
        </div>}
      </motion.article>
    </Reveal>
  );
}
