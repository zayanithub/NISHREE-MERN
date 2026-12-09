import { useId, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Banknote, CreditCard, Smartphone } from 'lucide-react';
import './TrustBadgesBlock.css';

const ICONS = {
  truck: ['M3 7h11v9H3z', 'M14 10h4l3 3v3h-7', 'M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', 'M17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'],
  return: ['M4 9h11a5 5 0 0 1 0 10H9', 'M8 5 4 9l4 4'],
  shield: ['M12 3 5 6v6c0 4.4 3 7.6 7 9 4-1.4 7-4.6 7-9V6z', 'm9 12 2 2 4-4'],
  lock: ['M6 11h12v9H6z', 'M8 11V8a4 4 0 0 1 8 0v3', 'M12 15v2'],
  leaf: ['M5 19c8 0 14-6 14-14-8 0-14 6-14 14z', 'M5 19 13 11'],
  chat: ['M4 5h16v11H9l-5 4z', 'M8 10h8'],
};

const STAR_PATH = 'm12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.5 2.9 1-6.1L3.2 9.5l6.1-.9z';

function BadgeIcon({ name, reduce }) {
  return (
    <svg
      width="23"
      height="23"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {(ICONS[name] || []).map((path, index) => (
        <motion.path
          key={path}
          d={path}
          initial={reduce ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: reduce ? 0 : 0.65, delay: reduce ? 0 : index * 0.08 }}
        />
      ))}
    </svg>
  );
}

function BadgeDetails({ badge, id, reduce }) {
  return (
    <motion.div
      key={badge.id}
      id={id}
      className="trust-badges__details"
      role="region"
      aria-label={`${badge.title} details`}
      initial={reduce ? false : { opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={reduce ? undefined : { opacity: 0, height: 0 }}
      transition={{ duration: reduce ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
    >
      <ol>
        {(badge.details || []).map((detail, index) => (
          <motion.li
            key={detail}
            initial={reduce ? false : { opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: reduce ? 0 : 0.07 + index * 0.06 }}
          >
            <span className="trust-badges__step">{index + 1}</span>
            <span>{detail}</span>
          </motion.li>
        ))}
      </ol>
    </motion.div>
  );
}

function PaymentIcon({ label }) {
  const normalizedLabel = label.toLowerCase();
  const Icon = normalizedLabel.includes('cash') || normalizedLabel.includes('delivery')
    ? Banknote
    : normalizedLabel.includes('phone') || normalizedLabel.includes('wallet')
      ? Smartphone
      : CreditCard;

  return (
    <span className="trust-badges__payment">
      <Icon size={15} strokeWidth={1.7} aria-hidden="true" />
      {label}
    </span>
  );
}

function RatingSummary({ rating, reviewCount, reduce }) {
  const value = Number(rating);
  const count = Number(reviewCount);
  if (!Number.isFinite(value) || value <= 0 || value > 5 || !Number.isInteger(count) || count < 1) return null;

  return (
    <div className="trust-badges__rating">
      <strong>{value.toFixed(1)}</strong>
      <span className="trust-badges__rating-copy">
        <span className="trust-badges__stars" role="img" aria-label={`${value.toFixed(1)} out of 5 stars`}>
          {Array.from({ length: 5 }, (_, index) => {
            const fill = Math.max(0, Math.min(1, value - index));
            return (
              <span className="trust-badges__star" key={index}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d={STAR_PATH} /></svg>
                <motion.span
                  className="trust-badges__star-fill"
                  initial={reduce ? false : { width: 0 }}
                  animate={{ width: `${fill * 100}%` }}
                  transition={{ duration: reduce ? 0 : 0.38, delay: reduce ? 0 : 0.14 + index * 0.06 }}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d={STAR_PATH} /></svg>
                </motion.span>
              </span>
            );
          })}
        </span>
        <span className="trust-badges__review-count">
          From {new Intl.NumberFormat('en-IN').format(count)} verified reviews
        </span>
      </span>
    </div>
  );
}

export default function TrustBadgesBlock({
  badges = [],
  rating,
  reviewCount,
  payments = [],
  theme,
  className = '',
}) {
  const id = useId();
  const reduce = Boolean(useReducedMotion());
  const [openBadge, setOpenBadge] = useState(null);
  const selectedBadge = badges.find((badge) => badge.id === openBadge);
  const ratingValue = Number(rating);
  const reviewTotal = Number(reviewCount);
  const hasRating = rating != null
    && reviewCount != null
    && Number.isFinite(ratingValue)
    && ratingValue > 0
    && ratingValue <= 5
    && Number.isInteger(reviewTotal)
    && reviewTotal > 0;
  const themeClass = ['light', 'dark'].includes(theme) ? ` trust-badges--${theme}` : '';
  const classes = `trust-badges${themeClass}${className ? ` ${className}` : ''}`;

  return (
    <section className={classes} aria-label="Why shop with Nishree">
      <div className="trust-badges__inner">
        <ul className="trust-badges__grid">
          {badges.map((badge, index) => {
            const isOpen = openBadge === badge.id;
            const inlineDetailsId = `${id}-${badge.id}-inline`;

            return (
              <motion.li
                className="trust-badges__item"
                key={badge.id}
                initial={reduce ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduce ? 0 : 0.4, delay: reduce ? 0 : index * 0.06 }}
              >
                <button
                  className={`trust-badges__trigger${isOpen ? ' is-open' : ''}`}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={isOpen ? `${id}-details ${inlineDetailsId}` : undefined}
                  onClick={() => setOpenBadge(isOpen ? null : badge.id)}
                >
                  <motion.span
                    className="trust-badges__icon-tile"
                    animate={{ rotate: isOpen && !reduce ? -5 : 0 }}
                    transition={{ duration: reduce ? 0 : 0.2 }}
                  >
                    <BadgeIcon name={badge.icon} reduce={reduce} />
                  </motion.span>
                  <span className="trust-badges__copy">
                    <span className="trust-badges__title">{badge.title}</span>
                    <span className="trust-badges__text">{badge.text}</span>
                  </span>
                  <motion.svg
                    className="trust-badges__toggle"
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    aria-hidden="true"
                    animate={{ rotate: isOpen ? 45 : 0 }}
                    transition={{ duration: reduce ? 0 : 0.2 }}
                  >
                    <path d="M12 5v14M5 12h14" />
                  </motion.svg>
                </button>
                <div className="trust-badges__inline-details">
                  <AnimatePresence initial={false}>
                    {isOpen && <BadgeDetails badge={badge} id={inlineDetailsId} reduce={reduce} />}
                  </AnimatePresence>
                </div>
              </motion.li>
            );
          })}
        </ul>

        <div className="trust-badges__desktop-details">
          <AnimatePresence initial={false} mode="wait">
            {selectedBadge && (
              <BadgeDetails badge={selectedBadge} id={`${id}-details`} reduce={reduce} />
            )}
          </AnimatePresence>
        </div>

        {(hasRating || payments.length > 0) && (
          <div className={`trust-badges__footer${hasRating ? '' : ' is-payments-only'}`}>
            <RatingSummary rating={rating} reviewCount={reviewCount} reduce={reduce} />
            {payments.length > 0 && (
              <div className="trust-badges__payment-group">
                <span className="trust-badges__payment-label">We accept</span>
                {payments.map((payment) => <PaymentIcon key={payment} label={payment} />)}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}