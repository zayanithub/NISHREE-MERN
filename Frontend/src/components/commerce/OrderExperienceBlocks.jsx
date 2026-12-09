import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight, CalendarDays, Check, CheckCircle2, ChevronDown, Copy, MapPin, Package,
  PackageCheck, Plus, Minus, Tag, Truck, X,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatPrice } from '../../utils/format';
import './OrderExperienceBlocks.css';

const formatDate = (date) => new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
}).format(date);

function addBusinessDays(from, days) {
  const date = new Date(from);
  let remaining = Math.max(0, Number(days) || 0);
  while (remaining > 0) {
    date.setDate(date.getDate() + 1);
    if (date.getDay() !== 0 && date.getDay() !== 6) remaining -= 1;
  }
  return date;
}

function optionPrice(option, country, currency) {
  const price = option.id === 'standard'
    ? country.standardPrice
    : option.id === 'express'
      ? country.expressPrice
      : country.nextDayPrice ?? country.expressPrice;
  return price !== null && price !== undefined && Number.isFinite(Number(price)) ? formatPrice(price, currency) : 'At checkout';
}

export function ShippingEstimator({
  countries = [],
  subtotal = 0,
  freeOver = null,
  currency = 'INR',
  store = {},
  onSelect,
  theme,
  className = '',
  resolvePostal,
}) {
  const reduceMotion = useReducedMotion();
  const postalRef = useRef(null);
  const [countryCode, setCountryCode] = useState(countries[0]?.code || '');
  const [postal, setPostal] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [estimate, setEstimate] = useState(null);
  const [selectedId, setSelectedId] = useState('standard');
  const country = countries.find((item) => item.code === countryCode) || countries[0];
  const remainingForFree = Number(freeOver) > 0 ? Math.max(0, Number(freeOver) - Number(subtotal || 0)) : null;
  const freeProgress = remainingForFree === null ? 0 : Math.min(100, (Number(subtotal || 0) / Number(freeOver)) * 100);

  const options = useMemo(() => {
    if (!country) return [];
    return [
      { id: 'standard', label: 'Standard delivery', days: country.standard, note: remainingForFree === 0 ? 'Free standard shipping' : 'Reliable delivery to your address' },
      ...(country.express ? [{ id: 'express', label: 'Express delivery', days: country.express, note: 'Priority handling' }] : []),
      ...(country.nextDay ? [{ id: 'next-day', label: 'Next-day delivery', days: [1, 1], note: 'Order timing and availability may vary' }] : []),
    ];
  }, [country, remainingForFree]);

  const chooseOption = (option) => {
    setSelectedId(option.id);
    if (estimate) onSelect?.(option, { country, postal: estimate.postal });
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!country) {
      setError('Delivery country is not configured yet.');
      return;
    }
    const normalizedPostal = postal.trim();
    const pattern = country.pattern instanceof RegExp ? country.pattern : null;
    const postalPattern = pattern ? new RegExp(pattern.source, pattern.flags.replace(/[gy]/g, '')) : null;
    if (!normalizedPostal || (postalPattern && !postalPattern.test(normalizedPostal))) {
      setError(`Enter a valid ${country.postalLabel || 'postal code'}.`);
      postalRef.current?.focus();
      return;
    }
    setChecking(true);
    setError('');
    try {
      const location = resolvePostal ? await resolvePostal(normalizedPostal, country) : null;
      if (location?.available === false) {
        setEstimate(null);
        setError(location.message || `We could not confirm delivery to ${normalizedPostal}.`);
        return;
      }
      const remotePrefixes = Array.isArray(country.remote) ? country.remote : [];
      const remote = remotePrefixes.some((prefix) => normalizedPostal.startsWith(String(prefix)));
      const clickedAt = new Date();
      const next = {
        postal: normalizedPostal,
        clickedAt,
        remote,
        location,
        extraDays: remote ? Number(country.remoteDays ?? 2) : 0,
        surcharge: remote ? Number(country.remotePrice ?? 15) : 0,
      };
      setEstimate(next);
      const selectedOption = options.find((option) => option.id === selectedId) || options[0];
      if (selectedOption) onSelect?.(selectedOption, { country, postal: normalizedPostal });
    } catch (requestError) {
      setEstimate(null);
      setError(requestError?.message || 'We could not check this postal code. Please try again.');
    } finally {
      setChecking(false);
    }
  };

  if (!country) return null;

  const selectedOption = options.find((option) => option.id === selectedId) || options[0];
  const deliveryRange = (option) => {
    if (!estimate || !option) return null;
    const offset = estimate.extraDays;
    const days = option.id === 'standard' ? estimate.location?.days || option.days : option.days;
    return [
      addBusinessDays(estimate.clickedAt, Number(days?.[0] || 0) + offset),
      addBusinessDays(estimate.clickedAt, Number(days?.[1] || 0) + offset),
    ];
  };
  const range = deliveryRange(selectedOption);
  const maxDays = selectedOption?.days?.[1] || 1;
  const progress = estimate ? Math.min(100, 100 / maxDays) : 0;

  return (
    <section className={`shipping-estimator${theme ? ` is-${theme}` : ''} ${className}`.trim()} aria-labelledby="shipping-estimator-title">
      <header className="shipping-estimator-heading">
        <span className="shipping-estimator-icon"><Truck size={18} aria-hidden="true" /></span>
        <div><h2 id="shipping-estimator-title">Delivery estimate</h2><p>Check delivery timing for your address.</p></div>
      </header>

      {remainingForFree !== null && (
        <div className={`shipping-free-progress${remainingForFree === 0 ? ' is-free' : ''}`} aria-live="polite">
          <div className="shipping-free-copy">
            {remainingForFree === 0
              ? <strong><CheckCircle2 size={15} /> Standard shipping is free</strong>
              : <span>Add <strong>{formatPrice(remainingForFree, currency)}</strong> more for free Standard shipping</span>}
            <span>{formatPrice(subtotal, currency)} / {formatPrice(freeOver, currency)}</span>
          </div>
          <div className="shipping-progress-track" role="progressbar" aria-label="Progress toward free standard shipping" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(freeProgress)}>
            <motion.span initial={reduceMotion ? false : { scaleX: 0 }} animate={{ scaleX: freeProgress / 100 }} transition={reduceMotion ? { duration: 0 } : { duration: 0.65, ease: [0.2, 0.7, 0.2, 1] }} />
          </div>
        </div>
      )}

      <div className="shipping-estimator-grid">
        <div className="shipping-estimator-entry">
          <form onSubmit={submit} noValidate aria-busy={checking}>
            <label htmlFor="shipping-country">Country</label>
            <span className="shipping-select-wrap">
              <select id="shipping-country" value={country.code} onChange={(event) => {
                setCountryCode(event.target.value);
                setPostal('');
                setEstimate(null);
                setError('');
              }}>
                {countries.map((item) => <option value={item.code} key={item.code}>{item.name}</option>)}
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </span>
            <label htmlFor="shipping-postal">{country.postalLabel || 'Postal code'}</label>
            <input
              ref={postalRef}
              id="shipping-postal"
              value={postal}
              onChange={(event) => { setPostal(event.target.value); setError(''); }}
              placeholder={country.placeholder || 'Enter your postal code'}
              autoComplete="postal-code"
              inputMode={country.code === 'IN' ? 'numeric' : 'text'}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'shipping-estimator-error' : undefined}
              disabled={checking}
            />
            {error && <p className="shipping-estimator-error" id="shipping-estimator-error" role="alert">{error}</p>}
            <button type="submit" className="shipping-estimate-button" disabled={checking}>
              {checking && <span className="shipping-spinner" aria-hidden="true" />}
              {checking ? 'Checking…' : estimate ? 'Update estimate' : 'Estimate delivery'}
              {!checking && <ArrowRight size={15} aria-hidden="true" />}
            </button>
          </form>
          <p className="shipping-origin">{store.name ? `Ships from ${store.name}` : 'Delivery information'}</p>
        </div>

        <div className="shipping-estimator-result" aria-live="polite">
          <AnimatePresence mode="wait">
            {estimate ? (
              <motion.div
                key={`${estimate.postal}-${estimate.clickedAt.getTime()}`}
                className="shipping-estimator-checked"
                initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0, y: -5 }}
                transition={reduceMotion ? { duration: 0 } : { duration: 0.24 }}
              >
                <p className="shipping-to"><MapPinIcon /> Shipping to <strong>{estimate.postal}, {country.name}</strong></p>
                {estimate.remote && <p className="shipping-remote-note">Remote-area delivery may add {formatPrice(estimate.surcharge, currency)} and {estimate.extraDays} business days.</p>}
                <div className="shipping-option-list" role="radiogroup" aria-label="Choose a delivery option">
                  {options.map((option) => {
                    const isSelected = option.id === selectedId;
                    const optionRange = deliveryRange(option);
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        className={`shipping-option${isSelected ? ' is-selected' : ''}`}
                        onClick={() => chooseOption(option)}
                        onKeyDown={(event) => {
                          if (!['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'].includes(event.key)) return;
                          event.preventDefault();
                          const direction = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1;
                          const currentIndex = options.findIndex((item) => item.id === option.id);
                          const nextIndex = (currentIndex + direction + options.length) % options.length;
                          event.currentTarget.parentElement?.querySelectorAll('[role="radio"]')[nextIndex]?.focus();
                          chooseOption(options[nextIndex]);
                        }}
                      >
                        {isSelected && <motion.span className="shipping-option-highlight" layoutId="shipping-option-highlight" transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 440, damping: 34 }} />}
                        <span className="shipping-option-radio" aria-hidden="true">{isSelected && <span />}</span>
                        <span className="shipping-option-copy"><strong>{option.label}</strong><small>{optionRange ? `${formatDate(optionRange[0])} – ${formatDate(optionRange[1])}` : `${option.days[0]}–${option.days[1]} business days`} · {option.note}</small></span>
                        <strong className="shipping-option-price">{option.id === 'standard' && remainingForFree === 0 ? 'Free' : optionPrice(option, country, currency)}</strong>
                      </button>
                    );
                  })}
                </div>
                <div className="shipping-delivery-timeline" aria-label="Delivery timeline">
                  <div className="shipping-timeline-line"><motion.span initial={reduceMotion ? false : { scaleY: 0 }} animate={{ scaleY: progress / 100 }} transition={reduceMotion ? { duration: 0 } : { duration: 0.7, ease: [0.2, 0.7, 0.2, 1] }} /></div>
                  <div className="shipping-timeline-step is-complete"><span><Check size={12} /></span><div><strong>Order today</strong><small>{formatDate(estimate.clickedAt)}</small></div></div>
                  <div className="shipping-timeline-step"><span><Package size={12} /></span><div><strong>Ships</strong><small>Preparation and dispatch</small></div></div>
                  <div className="shipping-timeline-step"><span><Truck size={12} /></span><div><strong>Arrives</strong><small>{range ? `${formatDate(range[0])} – ${formatDate(range[1])}` : 'Estimated after dispatch'}</small></div></div>
                </div>
                {store.address && <p className="shipping-store-address">{store.address}</p>}
              </motion.div>
            ) : (
              <motion.div key="shipping-empty" className="shipping-estimator-empty" initial={false} animate={{ opacity: 1 }}>
                <span><MapPin size={19} aria-hidden="true" /></span>
                <strong>Your delivery window, at a glance.</strong>
                <p>Enter your postal code to see the available service and estimated arrival dates.</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

export function ProductOrderSummary({
  product,
  variant,
  quantity,
  maxQuantity,
  unitPrice,
  compareAtPrice,
  currency = 'INR',
  onQuantityChange,
  onContinue,
  onBuyNow,
  loading = false,
  disabled = false,
  favoriteAction = null,
  className = '',
}) {
  const reduceMotion = useReducedMotion();
  const total = Number(unitPrice || 0) * Number(quantity || 1);
  const originalTotal = Number(compareAtPrice || 0) * Number(quantity || 1);
  return (
    <section className={`product-order-summary ${className}`.trim()} aria-labelledby="product-order-summary-title">
      <header>
        <div className="product-order-summary-heading">
          <h2 id="product-order-summary-title">Your selection</h2>
          {favoriteAction}
        </div>
        <span>{quantity} {quantity === 1 ? 'piece' : 'pieces'}</span>
      </header>
      <div className="product-summary-line">
        <div className="product-summary-image">{product?.image && <img src={product.image} alt="" width="64" height="76" loading="lazy" decoding="async" />}</div>
        <div className="product-summary-copy"><strong>{product?.name}</strong>{variant?.name && <small>{variant.name}</small>}<div className="product-summary-quantity" role="group" aria-label="Quantity">
          <button type="button" onClick={() => onQuantityChange(-1)} disabled={quantity <= 1 || loading} aria-label="Decrease quantity"><Minus size={13} /></button>
          <span aria-live="polite">{quantity}</span>
          <button type="button" onClick={() => onQuantityChange(1)} disabled={quantity >= maxQuantity || loading} aria-label="Increase quantity"><Plus size={13} /></button>
        </div></div>
        <div className="product-summary-prices"><strong>{formatPrice(total, currency)}</strong>{originalTotal > total && <del>{formatPrice(originalTotal, currency)}</del>}</div>
      </div>
      <div className="product-summary-totals">
        <div><span>Piece total</span><strong>{formatPrice(total, currency)}</strong></div>
        {originalTotal > total && <div className="product-summary-saving"><span>You save</span><strong>−{formatPrice(originalTotal - total, currency)}</strong></div>}
        <div><span>Shipping</span><span className="product-summary-shipping">Calculated at checkout</span></div>
      </div>
      <div className="product-summary-actions">
        <motion.button type="button" className="button button-primary" onClick={onContinue} disabled={disabled || loading} aria-busy={loading} whileTap={reduceMotion ? undefined : { scale: 0.985 }}>
          {loading ? <span className="shipping-spinner" aria-hidden="true" /> : null}
          {loading ? 'Adding to bag…' : 'Add to bag'} {!loading && <ArrowRight size={15} aria-hidden="true" />}
        </motion.button>
        <button type="button" className="button button-outline" onClick={onBuyNow} disabled={disabled || loading}>Buy now</button>
      </div>
    </section>
  );
}

export function CheckoutAccordion({
  step,
  title,
  description,
  summary,
  open,
  complete = false,
  onToggle,
  tools,
  onContinue,
  continueLabel = 'Continue',
  children,
}) {
  const reduceMotion = useReducedMotion();
  const contentId = `checkout-step-${step}-content`;
  return (
    <section className={`checkout-section checkout-accordion${open ? ' is-open' : ''}${complete ? ' is-complete' : ''}`}>
      <header className="checkout-accordion-heading">
        <button type="button" className="checkout-accordion-trigger" aria-expanded={open} aria-controls={contentId} onClick={onToggle}>
          <span className="checkout-accordion-number">{complete ? <Check size={14} /> : step}</span>
          <span className="checkout-accordion-heading-copy"><strong>{title}</strong><small>{open ? description : summary || description}</small></span>
          <ChevronDown className="checkout-accordion-chevron" size={17} aria-hidden="true" />
        </button>
        {open && tools}
      </header>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={contentId}
            className="checkout-accordion-body"
            initial={reduceMotion ? false : { height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={reduceMotion ? undefined : { height: 0, opacity: 0 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.24, ease: [0.2, 0.7, 0.2, 1] }}
          >
            <div className="checkout-accordion-content">{children}</div>
            {onContinue && <button type="button" className="checkout-step-continue" onClick={onContinue}>{continueLabel}<ArrowRight size={14} aria-hidden="true" /></button>}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

function offerValue(offer, currency) {
  return offer.discountType === 'percentage'
    ? `${Number(offer.discountValue)}% OFF`
    : `${formatPrice(offer.discountValue, currency)} OFF`;
}

export function CouponCodeBlock({
  subtotal,
  shipping = 0,
  coupons = [],
  currency = 'INR',
  onValidate,
  onApply,
  appliedCoupon = null,
  offersError = '',
  className = '',
}) {
  const reduceMotion = useReducedMotion();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showOffers, setShowOffers] = useState(true);
  const normalizedCode = code.toUpperCase().replace(/\s+/g, '').slice(0, 50);
  const bestOffer = coupons.reduce((best, offer) => {
    if (offer.isRestricted || Number(offer.minimumOrderValue || 0) > Number(subtotal || 0)) return best;
    const raw = offer.discountType === 'percentage'
      ? Number(subtotal || 0) * Number(offer.discountValue || 0) / 100
      : Number(offer.discountValue || 0);
    const amount = Math.min(Number(subtotal || 0), Number(offer.maxDiscount || raw), raw);
    return amount > (best?.amount || 0) ? { code: offer.code, amount } : best;
  }, null);

  const validate = async (requestedCode = normalizedCode) => {
    const normalized = String(requestedCode).toUpperCase().replace(/\s+/g, '').slice(0, 50);
    if (!normalized || busy) return;
    const offer = coupons.find((item) => item.code.toUpperCase() === normalized);
    if (offer?.minimumOrderValue > Number(subtotal || 0)) {
      const remaining = offer.minimumOrderValue - Number(subtotal || 0);
      setError(`${normalized} needs ${formatPrice(offer.minimumOrderValue, currency)} in your bag. Add ${formatPrice(remaining, currency)} more.`);
      return;
    }
    setBusy(true);
    setError('');
    setCode(normalized);
    try {
      const result = await onValidate(normalized);
      if (!result) {
        setError(`“${normalized}” isn't a valid code.`);
        return;
      }
      onApply(result);
      setCode('');
    } catch (validationError) {
      setError(validationError?.message || `“${normalized}” couldn't be applied. Please check the code and try again.`);
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    onApply(null);
    setError('');
  };

  return (
    <section className={`coupon-code-block ${className}`.trim()} aria-labelledby="coupon-code-title">
      <h3 id="coupon-code-title">Discount code</h3>
      <AnimatePresence mode="wait">
        {appliedCoupon ? (
          <motion.div key="coupon-applied" className="coupon-applied-ticket" initial={reduceMotion ? false : { opacity: 0, y: 7, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={reduceMotion ? undefined : { opacity: 0, y: -5 }} transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 370, damping: 28 }}>
            <span className="coupon-applied-check"><Check size={15} /></span>
            <span><strong>{appliedCoupon.code}</strong><small>{appliedCoupon.description || `${appliedCoupon.discountValue}${appliedCoupon.discountType === 'percentage' ? '%' : ` ${currency}`} off`} · −{formatPrice(appliedCoupon.discountAmount, currency)}</small></span>
            <button type="button" onClick={remove} aria-label={`Remove coupon ${appliedCoupon.code}`}>Remove</button>
          </motion.div>
        ) : (
          <motion.form key="coupon-entry" className="coupon-code-form" onSubmit={(event) => { event.preventDefault(); void validate(); }} animate={error ? (reduceMotion ? {} : { x: [0, -5, 5, -3, 0] }) : { x: 0 }} transition={reduceMotion ? { duration: 0 } : { duration: 0.28 }}>
            <label className="coupon-code-input-wrap" htmlFor="checkout-coupon-code"><Tag size={15} aria-hidden="true" /><input id="checkout-coupon-code" value={normalizedCode} onChange={(event) => { setCode(event.target.value); setError(''); }} placeholder="ENTER CODE" autoComplete="off" maxLength={50} aria-invalid={Boolean(error)} aria-describedby={error ? 'checkout-coupon-error' : undefined} /></label>
            <button type="submit" className="coupon-apply-button" disabled={busy || !normalizedCode}>{busy ? <span className="shipping-spinner" aria-hidden="true" /> : 'Apply'}</button>
          </motion.form>
        )}
      </AnimatePresence>
      {error && <p className="coupon-code-error" id="checkout-coupon-error" role="alert">{error}</p>}
      <div className="coupon-available-heading"><strong>Available offers</strong><button type="button" onClick={() => setShowOffers((visible) => !visible)} aria-expanded={showOffers}>{showOffers ? 'Hide' : `View ${coupons.length}`} <ChevronDown size={14} /></button></div>
      {showOffers && (offersError ? <p className="coupon-offers-note" role="status">Offers could not be loaded. You can still enter a code above.</p> : coupons.length ? (
        <div className="coupon-offers-list">
          {coupons.map((offer) => {
            const locked = Number(offer.minimumOrderValue || 0) > Number(subtotal || 0);
            const active = appliedCoupon?.code === offer.code;
            const remaining = Math.max(0, Number(offer.minimumOrderValue || 0) - Number(subtotal || 0));
            const expires = offer.expiresAt ? new Date(offer.expiresAt) : null;
            return (
              <article className={`coupon-offer-ticket${locked ? ' is-locked' : ''}${active ? ' is-applied' : ''}`} key={offer.code}>
                <span className="coupon-offer-stub"><strong>{offerValue(offer, currency)}</strong></span>
                <div className="coupon-offer-copy"><strong>{offer.code}{bestOffer?.code === offer.code && <em>Best value</em>}</strong><span>{offer.description || 'A little something for your order'}</span><small className={locked ? 'is-locked-note' : ''}>{locked ? `Add ${formatPrice(remaining, currency)} to unlock` : expires ? `Ends ${new Intl.DateTimeFormat('en-IN', { month: 'short', day: 'numeric' }).format(expires)}` : 'Available now'}</small></div>
                <button type="button" disabled={locked || busy || active} onClick={() => active ? remove() : void validate(offer.code)}>{locked ? 'Locked' : active ? 'Applied' : 'Apply'}</button>
              </article>
            );
          })}
        </div>
      ) : <p className="coupon-offers-note">No public offers are available right now.</p>)}
      {shipping > 0 && <span className="coupon-shipping-context">Delivery charge {formatPrice(shipping, currency)} is calculated separately.</span>}
    </section>
  );
}

function icsDate(value) {
  if (!value) return '';
  const normalized = String(value).replaceAll('-', '').slice(0, 8);
  if (!/^\d{8}$/.test(normalized)) return '';
  const date = new Date(Date.UTC(
    Number(normalized.slice(0, 4)),
    Number(normalized.slice(4, 6)) - 1,
    Number(normalized.slice(6, 8)),
  ));
  return date.getUTCFullYear() === Number(normalized.slice(0, 4))
    && date.getUTCMonth() === Number(normalized.slice(4, 6)) - 1
    && date.getUTCDate() === Number(normalized.slice(6, 8))
    ? normalized
    : '';
}

function localCalendarDate(value) {
  const normalized = icsDate(value);
  if (!normalized) return null;
  return new Date(
    Number(normalized.slice(0, 4)),
    Number(normalized.slice(4, 6)) - 1,
    Number(normalized.slice(6, 8)),
  );
}

function downloadCalendar(delivery, orderNumber) {
  const start = icsDate(delivery?.start);
  const requestedEnd = icsDate(delivery?.end);
  const end = requestedEnd && requestedEnd >= start ? requestedEnd : start;
  if (!start) return;
  const eventEnd = new Date(`${end.slice(0, 4)}-${end.slice(4, 6)}-${end.slice(6, 8)}T00:00:00`);
  eventEnd.setDate(eventEnd.getDate() + 1);
  const endDate = `${eventEnd.getFullYear()}${String(eventEnd.getMonth() + 1).padStart(2, '0')}${String(eventEnd.getDate()).padStart(2, '0')}`;
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Nishree Attire//Delivery//EN',
    'BEGIN:VEVENT',
    `UID:${encodeURIComponent(orderNumber)}@nishreeattire`,
    `DTSTAMP:${new Date().toISOString().replaceAll('-', '').replaceAll(':', '').replace(/\.\d{3}/, '')}`,
    `DTSTART;VALUE=DATE:${start}`,
    `DTEND;VALUE=DATE:${endDate}`,
    `SUMMARY:Nishree Attire delivery · ${orderNumber}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `Nishree-delivery-${String(orderNumber).replace(/[^a-zA-Z0-9-]/g, '-')}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const confirmationStages = [
  { key: 'placed', label: 'Order placed', Icon: Check },
  { key: 'packing', label: 'Being prepared', Icon: Package },
  { key: 'shipped', label: 'Shipped', Icon: Truck },
  { key: 'delivered', label: 'Delivered', Icon: PackageCheck },
];

export function OrderConfirmationBlock({
  orderNumber,
  customerName,
  email,
  lines = [],
  subtotal = 0,
  discount = 0,
  shipping = 0,
  codFee = 0,
  platformFee = 0,
  total = 0,
  currency = 'INR',
  address = [],
  delivery = {},
  payment = {},
  cancelMinutes = null,
  confirmationMessage,
  cancellationMessage,
  canCancel = false,
  isCancelled = false,
  signedIn = true,
  onBuyAgain,
  onCancel,
  onDownloadReceipt,
  className = '',
}) {
  const reduceMotion = useReducedMotion();
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [addingLineIds, setAddingLineIds] = useState([]);
  const [inCartIds, setInCartIds] = useState([]);
  const [remainingSeconds, setRemainingSeconds] = useState(() => cancelMinutes !== null && Number.isFinite(Number(cancelMinutes)) ? Math.max(0, Number(cancelMinutes) * 60) : null);
  const stageIndex = delivery.status === 'delivered' ? 3 : delivery.status === 'shipped' || delivery.status === 'in_transit' || delivery.status === 'out_for_delivery' ? 2 : delivery.status === 'processing' || delivery.status === 'ready_to_ship' ? 1 : 0;
  const schedule = useMemo(() => {
    const start = localCalendarDate(delivery.start);
    if (!start || !Number.isFinite(start.getTime())) return null;
    const requestedEnd = localCalendarDate(delivery.end);
    const end = requestedEnd && requestedEnd >= start ? requestedEnd : start;
    return `${formatDate(start)}${end.getTime() !== start.getTime() ? ` – ${formatDate(end)}` : ''}`;
  }, [delivery.start, delivery.end]);

  useEffect(() => {
    if (cancelMinutes === null || !Number.isFinite(Number(cancelMinutes))) return undefined;
    const expiresAt = Date.now() + Math.max(0, Number(cancelMinutes)) * 60_000;
    const updateRemaining = () => setRemainingSeconds(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000)));
    updateRemaining();
    const timer = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(timer);
  }, [cancelMinutes]);

  const submitCancel = async () => {
    if (!onCancel || cancelling) return;
    setCancelling(true);
    try {
      const result = await onCancel();
      if (result !== false) setConfirmingCancel(false);
    } catch (error) {
      toast.error(error?.message || 'We could not cancel this order. Please try again.');
    } finally {
      setCancelling(false);
    }
  };

  const submitBuyAgain = async (line) => {
    if (!onBuyAgain || addingLineIds.includes(line.id) || inCartIds.includes(line.id)) return;
    setAddingLineIds((current) => [...current, line.id]);
    try {
      const result = await onBuyAgain(line);
      if (result !== false) setInCartIds((current) => [...current, line.id]);
    } catch (error) {
      toast.error(error?.message || `Could not add ${line.name} to your bag. Please try again.`);
    } finally {
      setAddingLineIds((current) => current.filter((id) => id !== line.id));
    }
  };

  const copyOrderNumber = async () => {
    try {
      await navigator.clipboard.writeText(String(orderNumber || ''));
      toast.success('Order number copied.');
    } catch (error) {
      toast.error(`Could not copy the order number: ${error.message}`);
    }
  };

  const showCancelled = isCancelled;
  return (
    <section className={`order-confirmation-block${showCancelled ? ' is-cancelled' : ''} ${className}`.trim()} aria-labelledby="order-confirmation-title">
      <header className="order-confirmation-header">
        <span className="order-confirmation-mark" aria-hidden="true">
          {!showCancelled && !reduceMotion && [0, 1, 2, 3, 4, 5].map((index) => {
            const angle = (Math.PI * 2 * index) / 6;
            return <motion.i key={index} style={{ '--burst-x': `${Math.cos(angle) * 25}px`, '--burst-y': `${Math.sin(angle) * 25}px` }} initial={{ opacity: 0, x: 0, y: 0 }} animate={{ opacity: [0, 1, 0], x: `var(--burst-x)`, y: `var(--burst-y)` }} transition={{ duration: 0.55, delay: index * 0.025 }} />;
          })}
          {showCancelled ? <X size={25} /> : <motion.span initial={reduceMotion ? false : { scale: 0, rotate: -25 }} animate={{ scale: 1, rotate: 0 }} transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 340, damping: 16 }}><Check size={24} /></motion.span>}
        </span>
        <div>
          <h2 id="order-confirmation-title">{showCancelled ? 'Order cancelled' : `Thank you${customerName ? `, ${customerName.split(' ')[0]}` : ''}.`}</h2>
          <p>{showCancelled ? cancellationMessage || 'Your order is cancelled. Payment and any applicable refund status are shown below.' : confirmationMessage || 'Your order is confirmed. Your receipt and delivery updates are available below.'}</p>
          <button type="button" className="order-number-copy" onClick={() => void copyOrderNumber()}><span>Order</span><strong>{orderNumber}</strong><Copy size={14} aria-hidden="true" /></button>
        </div>
      </header>

      <div className="order-confirmation-card">
        <div className="order-confirmation-arrival">
          <div><span>Delivery estimate</span><strong>{showCancelled ? 'No delivery scheduled' : schedule || delivery.window || 'Updates after dispatch'}</strong>{delivery.method && <small>{delivery.method}</small>}</div>
          {schedule && !showCancelled && <button type="button" onClick={() => downloadCalendar(delivery, orderNumber)}><CalendarDays size={15} /> Add to calendar</button>}
        </div>
        <ol className="confirmation-timeline" aria-label="Order progress">
          {confirmationStages.map((stage, index) => {
            const complete = !showCancelled && index < stageIndex;
            const current = !showCancelled && index === stageIndex;
            const Icon = stage.Icon;
            return <li className={`${complete ? 'is-complete' : ''}${current ? ' is-current' : ''}`} key={stage.key}>
              <span className="confirmation-timeline-marker">{complete ? <Check size={13} /> : <Icon size={14} />}</span>
              <strong>{stage.label}</strong>
            </li>;
          })}
        </ol>
        <p className="confirmation-timeline-note">{showCancelled ? 'Contact customer care if you need help with this cancellation.' : 'Delivery dates are estimates and can change with carrier updates.'}</p>
        {canCancel && (cancelMinutes === null || remainingSeconds === null) && !showCancelled && (
          <p className="confirmation-cancel-window">You can cancel this order before preparation begins.</p>
        )}
        {cancelMinutes !== null && remainingSeconds !== null && !showCancelled && remainingSeconds > 0 && (
          <p className="confirmation-cancel-window">You can request a change for {Math.floor(remainingSeconds / 60)}:{String(remainingSeconds % 60).padStart(2, '0')}.</p>
        )}
        {canCancel && !showCancelled && onCancel && (
          <div className="confirmation-cancel">
            {confirmingCancel ? <>
              <strong>Cancel everything?</strong>
              <button type="button" onClick={() => setConfirmingCancel(false)} disabled={cancelling}>Keep it</button>
              <button type="button" className="is-danger" onClick={() => void submitCancel()} disabled={cancelling}>{cancelling ? <span className="shipping-spinner" /> : null}{cancelling ? 'Cancelling…' : 'Yes, cancel'}</button>
            </> : <button type="button" onClick={() => setConfirmingCancel(true)}>Cancel order <X size={14} /></button>}
          </div>
        )}
      </div>

      {lines.length > 0 && <div className="confirmation-items">
        <div className="confirmation-items-heading"><strong>Items in your order</strong>{onDownloadReceipt && <button type="button" onClick={onDownloadReceipt}>Download receipt <ArrowRight size={13} /></button>}</div>
        {lines.map((line) => <article className="confirmation-item" key={line.id}>
          <span className="confirmation-item-image">{line.image && <img src={line.image} alt="" width="54" height="64" loading="lazy" decoding="async" />}<small>{line.qty}</small></span>
          <span className="confirmation-item-copy"><strong>{line.name}</strong>{line.variant && <small>{line.variant}</small>}</span>
          <strong>{formatPrice(Number(line.lineTotal ?? Number(line.price || 0) * Number(line.qty || 1)), currency)}</strong>
          {onBuyAgain && line.product && <button
            type="button"
            className="confirmation-buy-again"
            onClick={() => void submitBuyAgain(line)}
            disabled={addingLineIds.includes(line.id) || inCartIds.includes(line.id)}
            aria-label={inCartIds.includes(line.id) ? `${line.name} is in your bag` : `Buy ${line.name} again`}
          >
            {addingLineIds.includes(line.id) ? <><span className="shipping-spinner" aria-hidden="true" /> Adding…</> : inCartIds.includes(line.id) ? '✓ In your bag' : 'Buy again'}
          </button>}
        </article>)}
        <div className="confirmation-total-lines">
          <div><span>Products</span><strong>{formatPrice(subtotal, currency)}</strong></div>
          {Number(discount) > 0 && <div><span>Discount</span><strong>−{formatPrice(discount, currency)}</strong></div>}
          <div><span>Delivery charge</span><strong>{Number(shipping) > 0 ? formatPrice(shipping, currency) : 'Free'}</strong></div>
          {Number(codFee) > 0 && <div><span>Cash-on-delivery fee</span><strong>{formatPrice(codFee, currency)}</strong></div>}
          {Number(platformFee) > 0 && <div><span>Service fee</span><strong>{formatPrice(platformFee, currency)}</strong></div>}
          <div className="confirmation-order-total"><span>Order total</span><strong>{formatPrice(total, currency)}</strong></div>
        </div>
      </div>}

      <div className="confirmation-detail-grid">
        <div><strong>Ships to</strong>{address.length ? address.map((line, index) => <span key={`${line}-${index}`}>{line}</span>) : <span>Address details are available below.</span>}</div>
        <div><strong>Payment</strong><span>{payment.method || 'Payment details below'}</span>{payment.status && <span>{payment.status}</span>}{email && <span>{email}</span>}</div>
      </div>
      {!signedIn && <p className="confirmation-account-note">Create an account to keep your order details together.</p>}
    </section>
  );
}

function MapPinIcon() {
  return <span className="shipping-map-pin"><MapPin size={14} aria-hidden="true" /></span>;
}
