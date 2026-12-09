import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import useReducedMotionPreference from '../hooks/useReducedMotionPreference';
import HandwritingText from './HandwritingText';
import './SignatureReveal.css';

const SETTLE_PAUSE_MS = 360;

function BrandLockup({ isLeaving, onWordmarkComplete }) {
  return (
    <motion.div
      className="signature-reel__lockup"
      initial={{ opacity: 0, y: 18 }}
      animate={isLeaving
        ? { opacity: 1, y: '-12vh' }
        : { opacity: 1, y: 0 }}
      transition={{
        duration: isLeaving ? 0.9 : 0.86,
        ease: isLeaving ? [0.65, 0, 0.35, 1] : [0.22, 1, 0.36, 1],
      }}
    >
      <HandwritingText
        as="h1"
        className="signature-reel__name"
        text="NISHREE"
        ariaLabel="Nishree"
        duration={0.84}
        stagger={0.24}
        strokeWidth={1.5}
        strokeColor="var(--shop-gold)"
        glowColor="var(--shop-gold)"
        glowIntensity={0.58}
        onComplete={onWordmarkComplete}
      />

      <motion.p
        className="signature-reel__attire"
        initial={{ opacity: 0, y: 8, letterSpacing: '0.58em' }}
        animate={{ opacity: 1, y: 0, letterSpacing: '0.42em' }}
        transition={{ duration: 0.48, delay: 0.42, ease: [0.22, 1, 0.36, 1] }}
      >
        ATTIRE
      </motion.p>

      <motion.span
        className="signature-reel__divider h-px"
        aria-hidden="true"
        initial={{ scaleX: 0, opacity: 0 }}
        animate={{ scaleX: 1, opacity: 1 }}
        transition={{ duration: 0.48, delay: 0.44, ease: [0.22, 1, 0.36, 1] }}
      />

      <motion.p
        className="signature-reel__tagline"
        initial={{ opacity: 0, y: 7 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.48, delay: 0.5, ease: [0.22, 1, 0.36, 1] }}
      >
        ELEGANCE IN EVERY THREAD
      </motion.p>
    </motion.div>
  );
}

export default function SignatureReveal({ onComplete }) {
  const reduceMotion = useReducedMotionPreference();
  const [isLeaving, setIsLeaving] = useState(false);
  const callbackRef = useRef(onComplete);
  const exitTimerRef = useRef(null);
  const exitingRef = useRef(false);
  const completedRef = useRef(false);

  useEffect(() => {
    callbackRef.current = onComplete;
  }, [onComplete]);

  const complete = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    callbackRef.current?.();
  }, []);

  const requestExit = useCallback(() => {
    if (completedRef.current || exitingRef.current) return;
    exitingRef.current = true;
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    setIsLeaving(true);
  }, []);

  const handleWordmarkComplete = useCallback(() => {
    if (completedRef.current || exitingRef.current || exitTimerRef.current !== null) return;
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      requestExit();
    }, SETTLE_PAUSE_MS);
  }, [requestExit]);

  useEffect(() => {
    if (reduceMotion) {
      complete();
      return undefined;
    }

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        requestExit();
      }
    };

    document.body.classList.add('signature-reveal-open');
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.classList.remove('signature-reveal-open');
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, [complete, reduceMotion, requestExit]);

  const handleAnimationComplete = useCallback(() => {
    if (exitingRef.current) complete();
  }, [complete]);

  if (reduceMotion) return null;

  return (
    <motion.div
      className="signature-reel fixed inset-0 z-[1500] grid place-items-center overflow-hidden"
      role="status"
      aria-label="Nishree Attire. Elegance in every thread."
      initial={{ opacity: 0 }}
      animate={{ opacity: isLeaving ? 0 : 1 }}
      transition={{
        duration: isLeaving ? 0.9 : 0.42,
        ease: isLeaving ? [0.65, 0, 0.35, 1] : [0.22, 1, 0.36, 1],
      }}
      onAnimationComplete={handleAnimationComplete}
    >
      <BrandLockup isLeaving={isLeaving} onWordmarkComplete={handleWordmarkComplete} />
    </motion.div>
  );
}
