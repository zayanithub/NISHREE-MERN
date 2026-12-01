import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import useReducedMotionPreference from '../hooks/useReducedMotionPreference';
import HandwritingText from './HandwritingText';
import './SignatureReveal.css';

const EXIT_START_MS = 1800;

function BrandLockup({ isLeaving }) {
  return (
    <motion.div
      className="signature-reel__lockup"
      initial={{ opacity: 0, y: 18, scale: 0.97, filter: 'blur(5px)' }}
      animate={isLeaving
        ? { opacity: 0, y: '-24vh', scale: 0.94, filter: 'blur(3px)' }
        : { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
      transition={{
        duration: isLeaving ? 0.76 : 0.82,
        ease: [0.22, 1, 0.36, 1],
      }}
    >
      <HandwritingText
        as="h1"
        className="signature-reel__name !text-[#292522] dark:!text-[#F2EBDD]"
        text="NISHREE"
        ariaLabel="Nishree"
        duration={0.78}
        stagger={0.07}
        strokeWidth={1.5}
        strokeColor="#d2b070"
        glowColor="#d2b070"
        glowIntensity={0.58}
      />

      <motion.p
        className="signature-reel__attire text-[#5A514B] dark:text-[#CFC3B0]"
        initial={{ opacity: 0, y: 8, letterSpacing: '0.58em', filter: 'blur(3px)' }}
        animate={{ opacity: 1, y: 0, letterSpacing: '0.42em', filter: 'blur(0px)' }}
        transition={{ duration: 0.48, delay: 0.42, ease: [0.22, 1, 0.36, 1] }}
      >
        ATTIRE
      </motion.p>

      <motion.span
        className="signature-reel__divider h-px bg-[#71675E] dark:bg-[#CDBB96]"
        aria-hidden="true"
        initial={{ scaleX: 0, opacity: 0 }}
        animate={{ scaleX: 1, opacity: 1 }}
        transition={{ duration: 0.48, delay: 0.44, ease: [0.22, 1, 0.36, 1] }}
      />

      <motion.p
        className="signature-reel__tagline text-[#5A514B] dark:text-[#CFC3B0]"
        initial={{ opacity: 0, y: 7, filter: 'blur(3px)' }}
        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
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
    setIsLeaving(true);
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      complete();
      return undefined;
    }

    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        requestExit();
      }
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    exitTimerRef.current = window.setTimeout(requestExit, EXIT_START_MS);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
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
      className="signature-reel fixed inset-0 z-[1500] grid place-items-center overflow-hidden bg-[#FAF8F5] text-[#292522] dark:bg-[#0F0E0D] dark:text-[#F2EBDD]"
      role="status"
      aria-label="Nishree Attire. Elegance in every thread."
      initial={{ opacity: 0 }}
      animate={{ opacity: isLeaving ? 0 : 1 }}
      transition={{ duration: isLeaving ? 0.76 : 0.42, ease: [0.22, 1, 0.36, 1] }}
      onAnimationComplete={handleAnimationComplete}
    >
      <BrandLockup isLeaving={isLeaving} />
    </motion.div>
  );
}
