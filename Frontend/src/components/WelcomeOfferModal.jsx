import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, Copy, Gift, Tag, Truck, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { normalizeApiError } from '../api/client';
import { newsletterApi } from '../api/newsletterApi';
import {
  getWelcomeOfferStorageKey,
  hasSeenWelcomeOffer,
  rememberWelcomeOfferClaimed,
  rememberWelcomeOfferDismissal,
} from './welcomeOfferState';
import './WelcomeOfferModal.css';

const iconByIndex = [Tag, Truck, Gift];

export default function WelcomeOfferModal({ offer }) {
  const reduceMotion = useReducedMotion();
  const dialogId = useId();
  const navigate = useNavigate();
  const closeButtonRef = useRef(null);
  const emailInputRef = useRef(null);
  const doneHeadingRef = useRef(null);
  const previousFocusRef = useRef(null);
  const storageKey = getWelcomeOfferStorageKey(offer.revision);
  const [open, setOpen] = useState(() => !hasSeenWelcomeOffer(storageKey));
  const [step, setStep] = useState('pick');
  const [selectedPerk, setSelectedPerk] = useState(offer.perks[0]?.id || '');
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');

  const rememberSeen = useCallback(() => {
    rememberWelcomeOfferDismissal(storageKey, offer.frequencyDays);
  }, [offer.frequencyDays, storageKey]);

  const close = useCallback(() => {
    rememberSeen();
    setOpen(false);
  }, [rememberSeen]);

  useEffect(() => {
    if (!open) return undefined;
    previousFocusRef.current = document.activeElement;
    document.body.classList.add('welcome-offer-open');
    closeButtonRef.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== 'Tab') return;
      const dialog = document.getElementById(dialogId);
      const focusable = [...(dialog?.querySelectorAll('button:not([disabled]), input:not([disabled]), a[href]') || [])]
        .filter((element) => element.getClientRects().length > 0);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.classList.remove('welcome-offer-open');
      if (previousFocusRef.current instanceof HTMLElement) previousFocusRef.current.focus();
    };
  }, [close, dialogId, open]);

  useEffect(() => {
    if (!open) return;
    if (step === 'email') emailInputRef.current?.focus({ preventScroll: true });
    if (step === 'done') doneHeadingRef.current?.focus({ preventScroll: true });
  }, [open, step]);

  const claim = async (event) => {
    event.preventDefault();
    if (!selectedPerk || !consent) return;
    if (!event.currentTarget.reportValidity()) return;
    setBusy(true);
    setError('');
    try {
      const subscription = await newsletterApi.subscribe({
        email,
        consent: true,
        source: 'welcome',
        perkId: selectedPerk,
        offerRevision: offer.revision,
      });
      rememberWelcomeOfferClaimed(storageKey);
      setResult(subscription);
      setStep('done');
      rememberSeen();
    } catch (requestError) {
      setError(normalizeApiError(requestError).message);
    } finally {
      setBusy(false);
    }
  };

  const copyCode = async () => {
    setCopyError('');
    try {
      await navigator.clipboard.writeText(result.perkCode);
      setCopied(true);
    } catch {
      setCopied(false);
      setCopyError('Copy was unavailable. Select the code above to copy it.');
    }
  };

  const handlePerkKeyDown = (event, index) => {
    if (!['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'].includes(event.key)) return;
    event.preventDefault();
    const step = ['ArrowDown', 'ArrowRight'].includes(event.key) ? 1 : -1;
    const nextIndex = (index + step + offer.perks.length) % offer.perks.length;
    const nextPerk = offer.perks[nextIndex];
    setSelectedPerk(nextPerk.id);
    document.getElementById(`${dialogId}-perk-${nextIndex}`)?.focus();
  };

  const continueShopping = () => {
    close();
    navigate('/shop');
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="welcome-offer-overlay"
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduceMotion ? undefined : { opacity: 0 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <motion.section
            id={dialogId}
            className="welcome-offer-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${dialogId}-title`}
            initial={reduceMotion ? false : { opacity: 0, y: 22, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: 12, scale: 0.99 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="welcome-offer-photo">
              <img src={offer.image} alt="Welcome offer image" width="900" height="1200" fetchPriority="high" />
              <span className="welcome-offer-photo-caption">Woven for the moments that matter</span>
            </div>
            <div className="welcome-offer-content">
              <button
                ref={closeButtonRef}
                className="welcome-offer-close"
                type="button"
                aria-label="Close welcome offer"
                onClick={close}
              >
                <X size={18} aria-hidden="true" />
              </button>

              <AnimatePresence mode="wait" initial={false}>
                {step === 'pick' && (
                  <motion.div
                    key="pick"
                    className="welcome-offer-step"
                    initial={reduceMotion ? false : { opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={reduceMotion ? undefined : { opacity: 0, x: -8 }}
                    transition={{ duration: reduceMotion ? 0 : 0.2 }}
                  >
                    <span className="welcome-offer-wordmark">NISHREE ATTIRE</span>
                    <h2 id={`${dialogId}-title`}>{offer.title}</h2>
                    <p className="welcome-offer-description">{offer.description}</p>
                    <fieldset className="welcome-offer-perks">
                      <legend>Choose your welcome offer</legend>
                      <div className="welcome-offer-perk-list" role="radiogroup" aria-label="Welcome offer choices">
                        {offer.perks.map((perk, index) => {
                          const Icon = iconByIndex[index] || Gift;
                          const active = selectedPerk === perk.id;
                          return (
                            <button
                              id={`${dialogId}-perk-${index}`}
                              key={perk.id}
                              className={`welcome-offer-perk${active ? ' is-selected' : ''}`}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              tabIndex={active ? 0 : -1}
                              onKeyDown={(event) => handlePerkKeyDown(event, index)}
                              onClick={() => setSelectedPerk(perk.id)}
                            >
                              <span className="welcome-offer-perk-icon"><Icon size={17} aria-hidden="true" /></span>
                              <span className="welcome-offer-perk-copy"><strong>{perk.title}</strong><small>{perk.detail}</small></span>
                              <span className="welcome-offer-radio" aria-hidden="true">{active && <Check size={12} />}</span>
                            </button>
                          );
                        })}
                      </div>
                    </fieldset>
                    <button className="welcome-offer-primary" type="button" onClick={() => setStep('email')}>
                      Claim this offer <ArrowRight size={16} aria-hidden="true" />
                    </button>
                    <button className="welcome-offer-dismiss" type="button" onClick={close}>Not now</button>
                  </motion.div>
                )}

                {step === 'email' && (
                  <motion.form
                    key="email"
                    className="welcome-offer-step"
                    onSubmit={claim}
                    noValidate
                    initial={reduceMotion ? false : { opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={reduceMotion ? undefined : { opacity: 0, x: -8 }}
                    transition={{ duration: reduceMotion ? 0 : 0.2 }}
                  >
                    <span className="welcome-offer-wordmark">NISHREE ATTIRE</span>
                    <h2 id={`${dialogId}-title`}>Your offer is nearly yours.</h2>
                    <p className="welcome-offer-description">Join the Nishree email list to reveal your code here. We’ll also send it to your email address.</p>
                    <label className="welcome-offer-email-label" htmlFor={`${dialogId}-email`}>Email address</label>
                    <input
                      id={`${dialogId}-email`}
                      name="email"
                      ref={emailInputRef}
                      className="welcome-offer-email"
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      autoComplete="email"
                      spellCheck={false}
                      placeholder="you@example.com"
                      required
                      maxLength={254}
                      aria-describedby={error ? `${dialogId}-error` : undefined}
                    />
                    <label className="welcome-offer-consent">
                      <input name="emailConsent" type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} required />
                      <span>I agree to receive email updates from Nishree Attire.</span>
                    </label>
                    {error && <p id={`${dialogId}-error`} className="welcome-offer-error" role="alert">{error}</p>}
                    <button className="welcome-offer-primary" type="submit" disabled={busy || !consent}>
                      {busy ? 'Saving your offer…' : 'Join and reveal my code'}
                      {!busy && <ArrowRight size={16} aria-hidden="true" />}
                    </button>
                    <button className="welcome-offer-back" type="button" onClick={() => setStep('pick')}>
                      <ArrowLeft size={14} aria-hidden="true" /> Choose a different offer
                    </button>
                    <p className="welcome-offer-privacy">Your email is used for Nishree Attire updates. See our <Link to="/policies/privacy">privacy policy</Link>.</p>
                  </motion.form>
                )}

                {step === 'done' && (
                  <motion.div
                    key="done"
                    className="welcome-offer-step"
                    role="status"
                    initial={reduceMotion ? false : { opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={reduceMotion ? undefined : { opacity: 0, x: -8 }}
                    transition={{ duration: reduceMotion ? 0 : 0.2 }}
                  >
                    <span className="welcome-offer-wordmark">NISHREE ATTIRE</span>
                    <h2 id={`${dialogId}-title`} ref={doneHeadingRef} tabIndex={-1}>Your welcome, beautifully wrapped.</h2>
                    <p className="welcome-offer-description">You’re subscribed. Use this code at checkout for your selected offer.</p>
                    <div className="welcome-offer-code">
                      <span>YOUR OFFER CODE</span>
                      <code>{result?.perkCode}</code>
                      <button type="button" onClick={copyCode} aria-label={`Copy offer code ${result?.perkCode}`}>
                        <Copy size={15} aria-hidden="true" /> {copied ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    {copyError && <p className="welcome-offer-error" role="status">{copyError}</p>}
                    {result?.notificationWarning && <p className="welcome-offer-warning" role="status">{result.notificationWarning}</p>}
                    <button className="welcome-offer-primary" type="button" onClick={continueShopping}>
                      Explore the collection <ArrowRight size={16} aria-hidden="true" />
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
