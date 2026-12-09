import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, LockKeyhole, Minus, Plus, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import ProductGallery from './ProductGallery';
import './ProductDetail.css';

const TAB_ORDER = ['description', 'specs', 'reviews'];
const TAB_LABELS = {
  description: 'Description',
  specs: 'Specs',
  reviews: 'Reviews',
};

function Star({ filled }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
      <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.5 2.9 1-6.1-4.3-4.3 6.1-.9L12 3Z" />
    </svg>
  );
}

function CartIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 4h2.4l2.1 10.2a1 1 0 0 0 1 .8h8.6a1 1 0 0 0 1-.8L19.5 8H6.2" />
      <circle cx="9.5" cy="19" r="1.2" />
      <circle cx="16.5" cy="19" r="1.2" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

function moveRadio(event) {
  const radios = Array.from(event.currentTarget.parentElement?.querySelectorAll('[role="radio"]') || []);
  const enabledRadios = radios.filter((radio) => !radio.disabled && radio.getAttribute('aria-disabled') !== 'true');
  const currentIndex = enabledRadios.indexOf(event.currentTarget);
  if (currentIndex < 0) return;

  const nextIndex = event.key === 'ArrowRight' || event.key === 'ArrowDown'
    ? (currentIndex + 1) % enabledRadios.length
    : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
      ? (currentIndex - 1 + enabledRadios.length) % enabledRadios.length
      : -1;
  if (nextIndex < 0) return;

  event.preventDefault();
  const nextRadio = enabledRadios[nextIndex];
  nextRadio.click();
  nextRadio.focus();
}

function clampIndex(index, length) {
  return Number.isInteger(index) && index >= 0 && index < length ? index : -1;
}

export default function ProductDetail({
  breadcrumb = [],
  breadcrumbLinks = [],
  title,
  brandLabel,
  sku,
  rating = 0,
  reviewCount,
  price,
  compareAtPrice,
  priceNote,
  badge,
  description,
  longDescription,
  reviewsBody,
  gallery = [],
  imageCredit,
  imageSourceUrl,
  activeImage,
  onImageChange,
  colors = [],
  sizes = [],
  sizeLabel = 'Size',
  selectionOptions = [],
  defaultColorIndex = 0,
  defaultSizeIndex = 0,
  defaultTab = 'description',
  buttonLabel = 'Add to Cart',
  onAddToCart,
  onSelectionChange,
  quantity: initialQuantity = 1,
  maxQuantity = 99,
  loading = false,
  disabled = false,
  availability,
  availabilityState = 'available',
  favoriteAction,
  secondaryAction,
  offerContent,
  deliveryContent,
  specs = [],
  theme = 'light',
  accentColor = 'var(--pdp-gold, #A66C1C)',
  className = '',
}) {
  const reduceMotion = Boolean(useReducedMotion());
  const addedTimer = useRef(null);
  const componentId = useId().replace(/:/g, '');
  const tabPanelId = `${componentId}-panel`;
  const [activeColorIndex, setActiveColorIndex] = useState(() => clampIndex(defaultColorIndex, colors.length));
  const [activeSizeIndex, setActiveSizeIndex] = useState(() => clampIndex(defaultSizeIndex, sizes.length));
  const [quantity, setQuantity] = useState(Math.max(1, Number(initialQuantity) || 1));
  const [tab, setTab] = useState(defaultTab);
  const [added, setAdded] = useState(false);
  const [localActiveImage, setLocalActiveImage] = useState(gallery[0]?.src || '');

  const galleryImages = useMemo(() => gallery.map((image, index) => ({
    url: image.src,
    altText: image.alt || title,
    isPrimary: index === 0,
  })).filter((image) => image.url), [gallery, title]);
  const selectedColor = colors[activeColorIndex]?.name || '';
  const selectedSize = sizes[activeSizeIndex] || '';
  const visibleTabs = TAB_ORDER.filter((key) => (
    key === 'description'
      ? Boolean(longDescription ?? description)
      : key === 'specs'
        ? specs.length > 0
        : reviewsBody !== undefined && reviewsBody !== null && reviewsBody !== false
  ));
  const currentTab = visibleTabs.includes(tab) ? tab : visibleTabs[0];
  const filledStars = Math.round(Math.max(0, Math.min(5, Number(rating) || 0)));
  const requestedMaxQuantity = Number(maxQuantity);
  const maxAllowedQuantity = Number.isFinite(requestedMaxQuantity)
    ? Math.max(1, Math.min(99, requestedMaxQuantity))
    : 99;

  useEffect(() => () => {
    if (addedTimer.current !== null) window.clearTimeout(addedTimer.current);
  }, []);

  const isValidSelection = (colorIndex, sizeIndex) => {
    if (!selectionOptions.length) return true;
    const color = colors[colorIndex]?.name || '';
    const size = sizes[sizeIndex] || '';
    return selectionOptions.some((option) => option.color === color && option.size === size);
  };

  const matchingOption = (colorIndex, sizeIndex) => {
    const color = colors[colorIndex]?.name || '';
    const size = sizes[sizeIndex] || '';
    return selectionOptions.find((option) => option.color === color && option.size === size);
  };

  const reportSelection = (colorIndex, sizeIndex, nextQuantity = quantity, updateImage = false) => {
    const option = matchingOption(colorIndex, sizeIndex);
    onSelectionChange?.({
      color: colors[colorIndex]?.name || '',
      size: sizes[sizeIndex] || '',
      quantity: nextQuantity,
      variantId: option?.variantId || '',
      image: option?.image || '',
    });
    if (updateImage && option?.image) {
      setLocalActiveImage(option.image);
      onImageChange?.(option.image);
    }
  };

  const selectColor = (index) => {
    let nextSizeIndex = activeSizeIndex;
    if (sizes.length && !isValidSelection(index, nextSizeIndex)) {
      nextSizeIndex = sizes.findIndex((_, sizeIndex) => isValidSelection(index, sizeIndex));
    }
    const nextQuantity = selectionOptions.length ? 1 : quantity;
    setActiveColorIndex(index);
    setActiveSizeIndex(nextSizeIndex);
    if (selectionOptions.length) setQuantity(nextQuantity);
    reportSelection(index, nextSizeIndex, nextQuantity, true);
  };

  const selectSize = (index) => {
    let nextColorIndex = activeColorIndex;
    if (colors.length && !isValidSelection(nextColorIndex, index)) {
      nextColorIndex = colors.findIndex((_, colorIndex) => isValidSelection(colorIndex, index));
    }
    const nextQuantity = selectionOptions.length ? 1 : quantity;
    setActiveColorIndex(nextColorIndex);
    setActiveSizeIndex(index);
    if (selectionOptions.length) setQuantity(nextQuantity);
    reportSelection(nextColorIndex, index, nextQuantity, true);
  };

  const isColorUnavailable = (index) => selectionOptions.length > 0
    && sizes.length > 0
    && activeSizeIndex >= 0
    && !isValidSelection(index, activeSizeIndex)
    && !sizes.some((_, sizeIndex) => isValidSelection(index, sizeIndex));
  const isSizeUnavailable = (index) => selectionOptions.length > 0
    && colors.length > 0
    && activeColorIndex >= 0
    && !isValidSelection(activeColorIndex, index)
    && !colors.some((_, colorIndex) => isValidSelection(colorIndex, index));

  const changeQuantity = (nextQuantity) => {
    const next = Math.max(1, Math.min(maxAllowedQuantity, nextQuantity));
    setQuantity(next);
    reportSelection(activeColorIndex, activeSizeIndex, next);
  };

  const selectImage = (source) => {
    setLocalActiveImage(source);
    onImageChange?.(source);
  };

  const handleAddToCart = async () => {
    if (disabled || loading) return;
    const result = await onAddToCart?.({
      color: selectedColor,
      size: selectedSize,
      quantity,
    });
    if (result === false) return;
    setAdded(true);
    if (addedTimer.current !== null) window.clearTimeout(addedTimer.current);
    addedTimer.current = window.setTimeout(() => setAdded(false), 1800);
  };

  const focusRing = { '--product-detail-focus': accentColor };

  return (
    <section
      className={`product-detail-block product-detail-block--${theme} ${className}`.trim()}
      aria-label={title}
      style={focusRing}
    >
      <div className="product-detail-block__inner">
        <div className="product-detail-block__columns">
          <div className="product-detail-block__gallery">
            <ProductGallery
              images={galleryImages}
              activeImage={activeImage || localActiveImage || galleryImages[0]?.url}
              onSelectImage={selectImage}
              productName={title}
              imageAltText={title}
              imageCredit={imageCredit}
              imageSourceUrl={imageSourceUrl}
            />
            {visibleTabs.length > 0 && (
              <div className="product-detail-block__tabs">
                <div role="tablist" aria-label="Product information" className="product-detail-block__tab-list">
                  {visibleTabs.map((key) => {
                    const selected = currentTab === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        id={`${componentId}-tab-${key}`}
                        aria-selected={selected}
                        aria-controls={tabPanelId}
                        tabIndex={selected ? 0 : -1}
                        onClick={() => setTab(key)}
                        onKeyDown={(event) => {
                          const index = visibleTabs.indexOf(key);
                          const nextIndex = event.key === 'ArrowRight'
                            ? (index + 1) % visibleTabs.length
                            : event.key === 'ArrowLeft'
                              ? (index - 1 + visibleTabs.length) % visibleTabs.length
                              : -1;
                          if (nextIndex < 0) return;
                          event.preventDefault();
                          setTab(visibleTabs[nextIndex]);
                          event.currentTarget.parentElement?.querySelectorAll('[role="tab"]')[nextIndex]?.focus();
                        }}
                      >
                        {TAB_LABELS[key]}
                        {selected && (
                          <motion.span
                            className="product-detail-block__tab-indicator"
                            layoutId={`${componentId}-tab-indicator`}
                            transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 40 }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div id={tabPanelId} role="tabpanel" aria-labelledby={`${componentId}-tab-${currentTab}`} className="product-detail-block__tab-panel">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={currentTab}
                      initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduceMotion ? undefined : { opacity: 0 }}
                      transition={{ duration: reduceMotion ? 0 : 0.18 }}
                    >
                      {currentTab === 'description' && (
                        <div className="product-detail-block__long-description">
                          {longDescription ?? description}
                        </div>
                      )}
                      {currentTab === 'specs' && (
                        <dl className="product-detail-block__specs">
                          {specs.map((spec) => (
                            <div key={spec.label}>
                              <dt>{spec.label}</dt>
                              <dd>{spec.value}</dd>
                            </div>
                          ))}
                        </dl>
                      )}
                      {currentTab === 'reviews' && reviewsBody}
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
            )}
          </div>

          <div className="product-detail-block__info">
            {breadcrumb.length > 0 && (
              <nav className="product-detail-block__breadcrumb" aria-label="Breadcrumb">
                <ol>
                  {breadcrumb.map((crumb, index) => (
                    <li key={`${crumb}-${index}`} aria-current={index === breadcrumb.length - 1 ? 'page' : undefined}>
                      {index > 0 && <span aria-hidden="true">/</span>}
                      {index < breadcrumb.length - 1 && breadcrumbLinks[index]
                        ? <Link to={breadcrumbLinks[index]}>{crumb}</Link>
                        : <span>{crumb}</span>}
                    </li>
                  ))}
                </ol>
              </nav>
            )}

            <div className="product-detail-block__title-row">
              <div>
                {brandLabel && <p className="product-detail-block__brand">{brandLabel}</p>}
                <h1>{title}</h1>
              </div>
              {favoriteAction}
            </div>
            {sku && <p className="product-detail-block__sku">SKU {sku}</p>}

            <div className="product-detail-block__rating">
              <span role="img" aria-label={`Rated ${filledStars} out of 5`} className="product-detail-block__stars">
                {[0, 1, 2, 3, 4].map((star) => <Star key={star} filled={star < filledStars} />)}
              </span>
              {reviewCount !== undefined && reviewCount !== null && (
                <span>({reviewCount.toLocaleString('en-IN')} {reviewCount === 1 ? 'review' : 'reviews'})</span>
              )}
            </div>

            <div className="product-detail-block__price">
              <strong>{price}</strong>
              {compareAtPrice && <del>{compareAtPrice}</del>}
              {priceNote && <span className="product-detail-block__price-note">{priceNote}</span>}
              {badge && (
                <span className="product-detail-block__badge" style={{
                  color: accentColor,
                  backgroundColor: `color-mix(in srgb, ${accentColor} 14%, transparent)`,
                }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M2.5 6.5h11v9h-11zM13.5 9.5h4l3 3v3h-7" />
                    <circle cx="7" cy="17.5" r="1.7" />
                    <circle cx="17" cy="17.5" r="1.7" />
                  </svg>
                  {badge}
                </span>
              )}
            </div>

            {description && <p className="product-detail-block__description">{description}</p>}
            {availability && (
              <p className={`product-detail-block__availability is-${availabilityState}`} aria-live="polite">
                <span aria-hidden="true" />
                {availability}
              </p>
            )}

            {colors.length > 0 && (
              <div className="product-detail-block__picker">
                <p>Color: <strong>{selectedColor || 'Choose a color'}</strong></p>
                <div role="radiogroup" aria-label="Color" className="product-detail-block__colors">
                  {colors.map((color, index) => {
                    const selected = activeColorIndex === index;
                    const unavailableColor = isColorUnavailable(index);
                    return (
                      <button
                        key={`${color.name}-${index}`}
                        type="button"
                        role="radio"
                        aria-label={color.name}
                        aria-checked={selected}
                        aria-disabled={unavailableColor}
                        disabled={unavailableColor}
                        tabIndex={selected || (activeColorIndex < 0 && index === 0) ? 0 : -1}
                        onClick={() => selectColor(index)}
                        onKeyDown={moveRadio}
                        style={{ '--swatch-color': color.color }}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {sizes.length > 0 && (
              <div className="product-detail-block__picker">
                <p>{sizeLabel}: <strong>{selectedSize || 'Choose an option'}</strong></p>
                <div role="radiogroup" aria-label={sizeLabel} className="product-detail-block__sizes">
                  {sizes.map((size, index) => {
                    const selected = activeSizeIndex === index;
                    const unavailableSize = isSizeUnavailable(index);
                    return (
                      <button
                        key={`${size}-${index}`}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        aria-disabled={unavailableSize}
                        disabled={unavailableSize}
                        tabIndex={selected || (activeSizeIndex < 0 && index === 0) ? 0 : -1}
                        onClick={() => selectSize(index)}
                        onKeyDown={moveRadio}
                      >
                        {size}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {offerContent && (
              <div className="product-detail-block__offer-slot">
                {offerContent}
              </div>
            )}

            <div className="product-detail-block__purchase">
              <div className="product-detail-block__quantity" role="group" aria-label="Quantity">
                <button type="button" onClick={() => changeQuantity(quantity - 1)} disabled={quantity <= 1} aria-label="Decrease quantity">
                  <Minus size={16} aria-hidden="true" />
                </button>
                <span aria-live="polite">{quantity}</span>
                <button type="button" onClick={() => changeQuantity(quantity + 1)} disabled={quantity >= maxAllowedQuantity} aria-label="Increase quantity">
                  <Plus size={16} aria-hidden="true" />
                </button>
              </div>
              <motion.button
                type="button"
                className="product-detail-block__add"
                onClick={handleAddToCart}
                whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                disabled={disabled || loading}
                aria-busy={loading}
              >
                {added ? <CheckIcon /> : <CartIcon />}
                <span aria-live="polite">{loading ? 'Adding to bag…' : added ? 'Added to cart' : buttonLabel}</span>
              </motion.button>
            </div>
            {secondaryAction && <div className="product-detail-block__secondary-action">{secondaryAction}</div>}
            {deliveryContent && (
              <div className="product-detail-block__delivery-slot">
                {deliveryContent}
              </div>
            )}
            <ul className="product-detail-block__reassurance" aria-label="Shopping information">
              <li><LockKeyhole size={15} strokeWidth={1.7} aria-hidden="true" /><span>Secure checkout</span></li>
              <li><Truck size={15} strokeWidth={1.7} aria-hidden="true" /><span>Delivery estimates by PIN</span></li>
              <li>
                <ArrowRight size={15} strokeWidth={1.7} aria-hidden="true" />
                <Link to="/policies/returns">Returns &amp; exchange policy</Link>
              </li>
            </ul>
          </div>

        </div>
      </div>
    </section>
  );
}
