import { useEffect, useState } from 'react';
import { ArrowRight, ArrowUpRight, CalendarDays, Check, Copy, MessageCircle, RefreshCw, Sparkles, Tag, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { catalogApi } from '../api/catalogApi';
import ResponsiveImage from '../components/ResponsiveImage';
import { formatPrice } from '../utils/format';
import { currentCouponOffers } from '../utils/couponOffers';
import { useSeoMeta } from '../utils/seo';
import './OffersPage.css';

function OfferCard({ offer, onCopy, copied }) {
  const isPercentage = offer.discountType === 'percentage';
  const discount = isPercentage ? `${offer.discountValue}%` : formatPrice(offer.discountValue);
  const expiryDate = new Date(offer.expiresAt);
  const expiryLabel = Number.isNaN(expiryDate.getTime())
    ? ''
    : new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(expiryDate);
  const conditions = [
    Number(offer.minimumOrderValue) > 0
      ? `Min. order ${formatPrice(offer.minimumOrderValue)}`
      : 'No minimum order',
    offer.isRestricted ? 'Selected styles apply' : 'On the collection',
  ];
  if (isPercentage && Number(offer.maxDiscount) > 0) {
    conditions.push(`Up to ${formatPrice(offer.maxDiscount)} off`);
  }

  return (
    <article className="offers-card">
      <div className="offers-card-topline">
        <span className="offers-card-label"><Sparkles size={14} aria-hidden="true" /> CURRENT OFFER</span>
        {expiryLabel && <span className="offers-card-expiry"><CalendarDays size={13} aria-hidden="true" /> Until {expiryLabel}</span>}
      </div>
      <div className="offers-card-deal">
        <strong>{discount}<small>OFF</small></strong>
        <p>{offer.description || 'A little something extra for your next Nishree find.'}</p>
      </div>
      <div className="offers-card-code">
        <div><span>YOUR CODE</span><strong>{offer.code}</strong></div>
        <button type="button" onClick={() => onCopy(offer.code)} aria-label={`${copied ? 'Copied' : 'Copy'} offer code ${offer.code}`}>
          {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
          {copied ? 'Copied' : 'Copy code'}
        </button>
      </div>
      <ul className="offers-card-conditions" aria-label="Offer details">
        {conditions.map((condition) => <li key={condition}>{condition}</li>)}
      </ul>
      <Link className="offers-card-shop" to="/shop">Shop the collection <ArrowUpRight size={15} aria-hidden="true" /></Link>
    </article>
  );
}

export default function OffersPage() {
  const [offerState, setOfferState] = useState({ status: 'loading', offers: [] });
  const [attempt, setAttempt] = useState(0);
  const [copiedCode, setCopiedCode] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    catalogApi.offers(controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return;
        setOfferState({ status: 'ready', offers: currentCouponOffers(response?.offers) });
      })
      .catch((error) => {
        if (controller.signal.aborted || error?.name === 'CanceledError' || error?.name === 'AbortError' || error?.code === 'ERR_CANCELED') return;
        setOfferState({ status: 'error', offers: [] });
      });
    return () => controller.abort();
  }, [attempt]);

  useSeoMeta({
    title: 'Offers & Coupons | Nishree Attire',
    description: 'Explore current Nishree Attire coupon codes, offer details and curated sarees for your next special moment.',
    path: '/offers',
  });

  const copyCode = async (code) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        const field = document.createElement('textarea');
        field.value = code;
        field.setAttribute('readonly', '');
        field.style.position = 'fixed';
        field.style.opacity = '0';
        document.body.appendChild(field);
        field.select();
        const copied = document.execCommand('copy');
        field.remove();
        if (!copied) throw new Error('Clipboard unavailable');
      }
      setCopiedCode(code);
      toast.success(`${code} copied. Add it at checkout.`);
    } catch {
      toast.error('Copy is unavailable here. You can select the code and copy it.');
    }
  };

  return (
    <div className="offers-page">
      <div className="offers-shell">
        <section className="offers-hero" aria-labelledby="offers-hero-title">
          <div className="offers-hero-copy">
            <span className="offers-eyebrow"><i aria-hidden="true" /> THE NISHREE OFFER EDIT</span>
            <h1 id="offers-hero-title">A little more<br /><em>to love.</em></h1>
            <p>Find a saree that feels like you, then make it yours with a little extra from us.</p>
            <div className="offers-hero-actions">
              <a className="offers-button offers-button-primary" href="#live-offers">Explore current offers <ArrowRight size={16} aria-hidden="true" /></a>
              <Link className="offers-text-link" to="/shop">Shop all sarees <ArrowUpRight size={15} aria-hidden="true" /></Link>
            </div>
            <div className="offers-hero-caption"><span>THOUGHTFULLY CHOSEN</span><span>MADE FOR YOUR MOMENTS</span></div>
          </div>
          <div className="offers-hero-visual">
            <ResponsiveImage
              src="/homepage-images/hero-maroon-temple.webp"
              alt="A model wearing a maroon and rose gold saree beside a carved temple wall"
              loading="eager"
              fetchPriority="high"
              decoding="async"
              width="1672"
              height="941"
              sizes="(max-width: 900px) calc(100vw - 36px), (max-width: 1100px) 48vw, 620px"
            />
            <div className="offers-hero-stamp"><span>THE NISHREE</span><strong>Offer edit</strong><i aria-hidden="true" /></div>
            <span className="offers-hero-image-note">A beautiful find, made even sweeter.</span>
          </div>
        </section>

        <section className="offers-service-strip" aria-label="Shopping with Nishree">
          <div><Truck size={18} aria-hidden="true" /><span><strong>Complimentary shipping</strong><small>On orders over ₹1,999</small></span></div>
          <div><Tag size={18} aria-hidden="true" /><span><strong>Easy to use</strong><small>Apply your code at checkout</small></span></div>
          <Link to="/contact"><MessageCircle size={18} aria-hidden="true" /><span><strong>Here to help</strong><small>Talk to our team</small></span><ArrowUpRight size={14} aria-hidden="true" /></Link>
        </section>

        <section className="offers-list-section" id="live-offers" aria-labelledby="live-offers-title">
          <div className="offers-section-heading">
            <div><span className="offers-eyebrow">A LITTLE SOMETHING FOR YOU</span><h2 id="live-offers-title">Current <em>offers.</em></h2></div>
            <span className="offers-count">{offerState.status === 'ready' ? `${String(offerState.offers.length).padStart(2, '0')} LIVE` : 'LIVE NOW'}</span>
          </div>

          {offerState.status === 'loading' ? (
            <div className="offers-card-grid" aria-label="Loading offers" role="status">
              {Array.from({ length: 3 }, (_, index) => <div className="offers-card-skeleton" key={index}><span /><i /><i /><i /></div>)}
            </div>
          ) : offerState.status === 'error' ? (
            <div className="offers-state" role="alert"><span className="offers-state-icon"><RefreshCw size={19} aria-hidden="true" /></span><h3>Offers are taking a moment.</h3><p>Please try again shortly or browse the collection while we reconnect.</p><button className="offers-button offers-button-secondary" type="button" onClick={() => { setOfferState({ status: 'loading', offers: [] }); setAttempt((value) => value + 1); }}>Try again <RefreshCw size={14} aria-hidden="true" /></button></div>
          ) : offerState.offers.length ? (
            <div className="offers-card-grid">{offerState.offers.map((offer) => <OfferCard key={offer.code} offer={offer} onCopy={copyCode} copied={copiedCode === offer.code} />)}</div>
          ) : (
            <div className="offers-state"><span className="offers-state-icon"><Sparkles size={19} aria-hidden="true" /></span><h3>Nothing live just now.</h3><p>Take a look at the latest pieces and check back for the next offer.</p><Link className="offers-button offers-button-secondary" to="/new-arrivals">Meet the new arrivals <ArrowRight size={14} aria-hidden="true" /></Link></div>
          )}
          <p className="offers-fine-print">Offer eligibility, minimum order values and any listed restrictions are shown on each offer. Add the code at checkout to apply it.</p>
        </section>

        <section className="offers-bottom-cta" aria-label="Explore the Nishree collection">
          <div><span className="offers-eyebrow">YOUR NEXT FAVOURITE IS HERE</span><h2>Find the one that feels <em>like you.</em></h2><p>Take your time, explore the collection and find a drape for the moments ahead.</p></div>
          <Link className="offers-button offers-button-light" to="/shop">Explore the collection <ArrowRight size={16} aria-hidden="true" /></Link>
        </section>
      </div>
    </div>
  );
}
