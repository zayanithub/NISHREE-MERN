import { useEffect, useRef, useState } from 'react';
import useReducedMotionPreference from '../hooks/useReducedMotionPreference';
import './Reveal.css';

const DIRECTIONS = {
  up: { x: 0, y: 1 },
  down: { x: 0, y: -1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  fade: { x: 0, y: 0 },
};

const VARIANTS = new Set([
  'default',
  'fade',
  'soft-scale',
  'blur',
  'editorial',
  'mask-up',
  'mask-left',
  'product',
]);

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function getEaseValue(ease) {
  if (Array.isArray(ease) && ease.length === 4) {
    return `cubic-bezier(${ease.join(',')})`;
  }

  return typeof ease === 'string' ? ease : 'cubic-bezier(0.22, 1, 0.36, 1)';
}

/**
 * Reveal
 *
 * Scroll-triggered entrance motion for editorial sections, product imagery,
 * cards and headings. The component uses IntersectionObserver, respects the
 * user's reduced-motion preference, and keeps content visible when the API is
 * unavailable.
 */
export function Reveal({
  children,
  className = '',
  as = 'div',

  // Motion settings
  variant = 'default',
  direction = 'up',
  distance = 20,
  duration = 0.85,
  delay = 0,
  initialScale = 1,
  blur = 0,
  ease = [0.22, 1, 0.36, 1],

  // Optional child cascade. Example: <Reveal staggerChildren={0.08}>...</Reveal>
  staggerChildren = 0,
  staggerDistance = 14,

  // Scroll settings
  once = true,
  amount = 0.14,
  margin = '0px 0px -48px 0px',
  root,
  disabled = false,

  ...props
}) {
  const elementRef = useRef(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const shouldReduceMotion = useReducedMotionPreference();
  const Component = as;
  const hasIntersectionObserver =
    typeof window !== 'undefined' && 'IntersectionObserver' in window;

  const safeDirection = DIRECTIONS[direction] ? direction : 'up';
  const offset = DIRECTIONS[safeDirection];
  const safeVariant = VARIANTS.has(variant) ? variant : 'default';
  const safeAmount = clamp(Number(amount) || 0, 0, 1);
  const safeDuration = clamp(Number(duration) || 0, 0, 2);
  const safeDelay = clamp(Number(delay) || 0, 0, 5);
  const safeDistance = clamp(Number(distance) || 0, 0, 120);
  const safeScale = clamp(Number(initialScale) || 1, 0.85, 1.1);
  const safeBlur = clamp(Number(blur) || 0, 0, 20);
  const safeStagger = clamp(Number(staggerChildren) || 0, 0, 0.5);
  const safeStaggerDistance = clamp(Number(staggerDistance) || 0, 0, 48);

  const style = {
    ...props.style,
    '--reveal-x': `${offset.x * safeDistance}px`,
    '--reveal-y': `${offset.y * safeDistance}px`,
    '--reveal-scale': safeScale,
    '--reveal-blur': `${safeBlur}px`,
    '--reveal-duration': `${safeDuration}s`,
    '--reveal-delay': `${safeDelay}s`,
    '--reveal-ease': getEaseValue(ease),
    '--reveal-stagger': `${safeStagger}s`,
    '--reveal-child-distance': `${safeStaggerDistance}px`,
  };

  useEffect(() => {
    const element = elementRef.current;

    if (disabled || shouldReduceMotion || !element || !hasIntersectionObserver) {
      setIsReady(false);
      setIsVisible(true);
      return undefined;
    }

    setIsVisible(false);
    setIsReady(true);

    const observer = new IntersectionObserver(
      ([entry]) => {
        const entered = entry.isIntersecting && entry.intersectionRatio >= safeAmount;

        if (entered) {
          setIsVisible(true);
          if (once) observer.unobserve(element);
        } else if (!once) {
          setIsVisible(false);
        }
      },
      {
        root: root || null,
        rootMargin: margin,
        threshold: safeAmount,
      },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [
    disabled,
    hasIntersectionObserver,
    margin,
    once,
    root,
    safeAmount,
    shouldReduceMotion,
  ]);

  const visible = disabled || shouldReduceMotion || !hasIntersectionObserver || isVisible;
  const classes = [
    'reveal',
    `reveal--${safeVariant}`,
    `reveal--${safeDirection}`,
    safeStagger > 0 ? 'reveal--stagger' : '',
    visible ? 'is-visible' : '',
    className,
  ].filter(Boolean).join(' ');

  return (
    <Component
      {...props}
      ref={elementRef}
      className={classes}
      style={style}
      data-reveal-ready={isReady ? 'true' : undefined}
      data-reveal-state={visible ? 'visible' : 'hidden'}
    >
      {children}
    </Component>
  );
}

export default Reveal;
