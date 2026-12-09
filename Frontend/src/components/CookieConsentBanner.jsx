import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Cookie } from 'lucide-react';
import {
  COOKIE_CONSENT_STORAGE_KEY,
  readCookieConsent,
  writeCookieConsent,
} from '../utils/cookieConsent';
import './CookieConsentBanner.css';

const DEFAULT_CATEGORIES = [
  {
    id: 'necessary',
    label: 'Strictly necessary',
    description: 'Support sign-in, your bag and secure checkout.',
    required: true,
  },
  {
    id: 'analytics',
    label: 'Analytics',
    description: 'Allow analytics technologies to measure how the store is used.',
  },
  {
    id: 'marketing',
    label: 'Marketing',
    description: 'Allow marketing technologies to measure campaigns and tailor offers.',
  },
  {
    id: 'preferences',
    label: 'Preferences',
    description: 'Remember choices such as your preferred theme.',
  },
];

function createConsent(categories, source = {}) {
  return Object.fromEntries(categories.map((category) => {
    const hasSavedChoice = Object.prototype.hasOwnProperty.call(source, category.id);
    const enabled = hasSavedChoice
      ? source[category.id] === true
      : Boolean(category.defaultEnabled);
    return [category.id, Boolean(category.required || enabled)];
  }));
}

function ConsentSwitch({ category, checked, id, onChange, reduceMotion }) {
  return (
    <button
      type="button"
      className="cookie-consent-switch"
      role="switch"
      aria-checked={checked}
      aria-labelledby={`${id}-label`}
      aria-describedby={`${id}-description`}
      disabled={category.required}
      onClick={onChange}
    >
      <motion.span
        className="cookie-consent-switch-thumb"
        initial={false}
        animate={{ x: checked ? 18 : 0 }}
        transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 600, damping: 34 }}
      />
    </button>
  );
}

export function CookieConsentBanner({
  categories = DEFAULT_CATEGORIES,
  title = 'We use cookies',
  message = 'Necessary storage keeps your bag and account working. Choose which optional categories we may use, and change your choice at any time.',
  policyHref = '/policies/privacy',
  policyLabel = 'Privacy policy',
  variant = 'card',
  position = 'left',
  onConsentChange,
  storageKey = COOKIE_CONSENT_STORAGE_KEY,
  forceOpen = false,
  delay = 0.6,
  showReopen = true,
  contained = false,
  theme = 'light',
  className = '',
}) {
  const id = useId();
  const reduceMotion = Boolean(useReducedMotion());
  const [preferences, setPreferences] = useState(() => createConsent(categories));
  const activePreferences = createConsent(categories, preferences);
  const [open, setOpen] = useState(false);
  const [customize, setCustomize] = useState(false);
  const [decided, setDecided] = useState(false);
  const reopenButtonRef = useRef(null);
  const categoriesRef = useRef(categories);
  const onConsentChangeRef = useRef(onConsentChange);

  useEffect(() => {
    categoriesRef.current = categories;
    onConsentChangeRef.current = onConsentChange;
  }, [categories, onConsentChange]);

  const notifyConsentChange = useCallback((consent) => {
    try {
      const result = onConsentChangeRef.current?.(consent);
      if (result && typeof result.then === 'function') {
        result.catch((error) => console.error('Cookie consent update failed:', error));
      }
    } catch (error) {
      console.error('Cookie consent update failed:', error);
    }
  }, []);

  const delayMs = Number.isFinite(Number(delay)) ? Math.max(0, Number(delay)) * 1000 : 0;

  useEffect(() => {
    const saved = readCookieConsent(storageKey);
    const hasSavedChoice = saved
      && categoriesRef.current.some((category) => typeof saved[category.id] === 'boolean');

    if (hasSavedChoice) {
      const restored = createConsent(categoriesRef.current, saved);
      setPreferences(restored);
      writeCookieConsent(restored, storageKey);
    } else if (saved) {
      console.warn('Saved cookie consent does not contain any current category choices.');
    }

    const timer = window.setTimeout(() => {
      if (hasSavedChoice) setDecided(true);
      if (forceOpen || !hasSavedChoice) {
        setOpen(true);
        if (forceOpen) setCustomize(true);
      }
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [delayMs, forceOpen, storageKey]);

  const saveConsent = (values) => {
    const consent = createConsent(categories, values);
    setPreferences(consent);
    writeCookieConsent(consent, storageKey);
    notifyConsentChange(consent);
    setOpen(false);
    setCustomize(false);
    setDecided(true);
    if (showReopen) {
      window.requestAnimationFrame(() => reopenButtonRef.current?.focus());
    }
  };

  const chooseAll = (enabled) => {
    saveConsent(Object.fromEntries(categories.map((category) => [category.id, enabled])));
  };

  const positionStyle = variant === 'bar'
    ? {
      left: 12,
      right: 12,
      bottom: 'max(12px, env(safe-area-inset-bottom))',
    }
    : {
      bottom: 'max(16px, env(safe-area-inset-bottom))',
      [position]: `max(16px, env(safe-area-inset-${position === 'left' ? 'left' : 'right'}))`,
      width: 'min(380px, calc(100vw - 32px))',
    };
  const placementClass = variant === 'card' ? `is-${position}` : '';
  const bannerClassName = [
    'cookie-consent-banner',
    `is-${variant}`,
    `is-${theme}`,
    placementClass,
    contained ? 'is-contained' : '',
    className,
  ].filter(Boolean).join(' ');
  const optionsId = `${id}-preferences`;

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.section
            key="cookie-consent"
            className={bannerClassName}
            role="dialog"
            aria-modal="false"
            aria-labelledby={`${id}-title`}
            aria-describedby={`${id}-message`}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
            transition={reduceMotion
              ? { duration: 0.16, ease: 'easeOut' }
              : { type: 'spring', stiffness: 380, damping: 34 }}
            style={{
              position: contained ? 'absolute' : 'fixed',
              ...positionStyle,
              maxHeight: variant === 'bar' ? 'min(86dvh, 720px)' : 'min(82dvh, 640px)',
            }}
          >
            <div className="cookie-consent-intro">
              <Cookie className="cookie-consent-icon" size={23} strokeWidth={1.6} aria-hidden="true" />
              <div className="cookie-consent-copy">
                <h2 id={`${id}-title`}>{title}</h2>
                <p id={`${id}-message`}>
                  {message}{' '}
                  {policyHref && <a href={policyHref}>{policyLabel}</a>}
                </p>
              </div>
            </div>

            <div className="cookie-consent-actions">
              <button
                type="button"
                className="cookie-consent-customize"
                aria-expanded={customize}
                aria-controls={optionsId}
                onClick={() => setCustomize((current) => !current)}
              >
                {customize ? 'Hide options' : 'Customize'}
              </button>
              <div className="cookie-consent-choice-buttons">
                <button type="button" className="cookie-consent-button is-reject" onClick={() => chooseAll(false)}>
                  Reject all
                </button>
                <button type="button" className="cookie-consent-button is-accept" onClick={() => chooseAll(true)}>
                  Accept all
                </button>
              </div>
            </div>

            <AnimatePresence initial={false}>
              {customize && (
                <motion.div
                  key="cookie-preferences"
                  id={optionsId}
                  className="cookie-consent-preferences"
                  initial={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                  transition={reduceMotion
                    ? { duration: 0.12, ease: 'easeOut' }
                    : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                >
                  <ul className="cookie-consent-categories">
                    {categories.map((category, index) => {
                      const categoryId = `${id}-category-${index}`;
                      const checked = Boolean(activePreferences[category.id]);
                      return (
                        <li className="cookie-consent-category" key={category.id}>
                          <div className="cookie-consent-category-copy">
                            <span id={`${categoryId}-label`} className="cookie-consent-category-label">
                              {category.label}
                              {category.required && <span className="cookie-consent-always-on">Always on</span>}
                            </span>
                            <p id={`${categoryId}-description`}>{category.description}</p>
                          </div>
                          <ConsentSwitch
                            category={category}
                            checked={checked}
                            id={categoryId}
                            reduceMotion={reduceMotion}
                            onChange={() => setPreferences((current) => ({
                              ...createConsent(categories, current),
                              [category.id]: !checked,
                            }))}
                          />
                        </li>
                      );
                    })}
                  </ul>
                  <div className="cookie-consent-save-row">
                    <button type="button" className="cookie-consent-button is-accept" onClick={() => saveConsent(preferences)}>
                      Save preferences
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.section>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showReopen && decided && !open && (
          <motion.button
            key="cookie-settings-reopen"
            ref={reopenButtonRef}
            type="button"
            className={`cookie-consent-reopen is-${theme}${contained ? ' is-contained' : ''} is-${position}`}
            aria-label="Cookie settings"
            title="Cookie settings"
            onClick={() => {
              setCustomize(true);
              setOpen(true);
            }}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.86 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.86 }}
            transition={reduceMotion ? { duration: 0.14 } : { type: 'spring', stiffness: 420, damping: 30 }}
            style={{
              position: contained ? 'absolute' : 'fixed',
              bottom: 'max(16px, env(safe-area-inset-bottom))',
              [position]: `max(16px, env(safe-area-inset-${position === 'left' ? 'left' : 'right'}))`,
            }}
          >
            <Cookie size={19} strokeWidth={1.6} aria-hidden="true" />
          </motion.button>
        )}
      </AnimatePresence>
    </>
  );
}

export default CookieConsentBanner;
