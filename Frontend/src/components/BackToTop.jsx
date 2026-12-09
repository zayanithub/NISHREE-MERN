import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowUp } from 'lucide-react';
import './BackToTop.css';

const SIZE = 48;
const STROKE = 2.5;
const RADIUS = (SIZE - STROKE * 2) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export default function BackToTop({ threshold = 400, smooth = true, showProgress = true }) {
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const frameId = useRef(0);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const measure = () => {
      frameId.current = 0;
      const scrollTop = Math.max(0, window.scrollY || document.documentElement.scrollTop);
      const scrollableHeight = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

      setVisible(scrollTop > threshold);
      if (showProgress) {
        setProgress(scrollableHeight ? Math.min(1, scrollTop / scrollableHeight) : 0);
      }
    };

    const scheduleMeasure = () => {
      if (frameId.current) return;
      frameId.current = window.requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener('scroll', scheduleMeasure, { passive: true });
    window.addEventListener('resize', scheduleMeasure);

    return () => {
      window.removeEventListener('scroll', scheduleMeasure);
      window.removeEventListener('resize', scheduleMeasure);
      if (frameId.current) window.cancelAnimationFrame(frameId.current);
    };
  }, [showProgress, threshold]);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: smooth && !reduceMotion ? 'smooth' : 'auto' });
  };

  return (
    <AnimatePresence initial={false}>
      {visible && (
        <motion.button
          type="button"
          className="back-to-top"
          aria-label="Back to top"
          onClick={scrollToTop}
          initial={reduceMotion ? false : { opacity: 0, scale: 0.75, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={reduceMotion ? undefined : { opacity: 0, scale: 0.85, y: 8 }}
          transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 30 }}
          whileHover={reduceMotion ? undefined : { y: -2 }}
          whileTap={reduceMotion ? undefined : { scale: 0.94 }}
        >
          {showProgress && (
            <svg className="back-to-top-progress" viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
              <circle
                className="back-to-top-progress-track"
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={RADIUS}
                fill="none"
                strokeWidth={STROKE}
              />
              <circle
                className="back-to-top-progress-value"
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={RADIUS}
                fill="none"
                strokeWidth={STROKE}
                strokeDasharray={CIRCUMFERENCE}
                strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
                strokeLinecap="round"
                transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
              />
            </svg>
          )}
          <ArrowUp className="back-to-top-icon" size={18} strokeWidth={1.8} aria-hidden="true" />
        </motion.button>
      )}
    </AnimatePresence>
  );
}
