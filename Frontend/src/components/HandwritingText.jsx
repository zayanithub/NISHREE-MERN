import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import useReducedMotionPreference from '../hooks/useReducedMotionPreference';
import './HandwritingText.css';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export default function HandwritingText({
  text,
  as = 'span',
  className = '',
  ariaLabel,
  duration = 0.72,
  stagger = 0.07,
  strokeWidth = 1.4,
  strokeColor = '#d2b070',
  glowColor = '#d2b070',
  glowIntensity = 0.55,
  trigger = 'mount',
  once = true,
  style,
  ...props
}) {
  const rootRef = useRef(null);
  const [isInView, setIsInView] = useState(false);
  const reduceMotion = useReducedMotionPreference();
  const Tag = as;
  const safeText = String(text ?? '');
  const safeTrigger = trigger === 'view' ? 'view' : 'mount';
  const hasIntersectionObserver =
    typeof window !== 'undefined' && 'IntersectionObserver' in window;
  const revealed = safeTrigger === 'mount' || reduceMotion || !hasIntersectionObserver || isInView;
  const safeDuration = clamp(Number(duration) || 0.72, 0.2, 3);
  const safeStagger = clamp(Number(stagger) || 0, 0, 0.5);
  const safeStrokeWidth = clamp(Number(strokeWidth) || 1.4, 0.2, 8);
  const safeGlowIntensity = clamp(Number(glowIntensity) || 0, 0, 1);
  const letters = Array.from(safeText);

  useEffect(() => {
    const element = rootRef.current;
    if (
      safeTrigger !== 'view' ||
      reduceMotion ||
      !hasIntersectionObserver ||
      !element
    ) {
      return undefined;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsInView(entry.isIntersecting);
        if (once && entry.isIntersecting) observer.unobserve(element);
      },
      { rootMargin: '0px 0px -40px 0px', threshold: 0.16 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasIntersectionObserver, once, reduceMotion, safeTrigger]);

  useLayoutEffect(() => {
    if (reduceMotion) return undefined;
    const root = rootRef.current;
    if (!root) return undefined;
    let cancelled = false;

    const measureGlyphs = () => {
      if (cancelled) return;
      root.querySelectorAll('[data-handwriting-glyph]').forEach((glyph) => {
        const textNode = glyph.querySelector('text');
        if (!textNode) return;
        const width = textNode.getComputedTextLength();
        if (!width) return;
        const viewWidth = width + 8;
        glyph.setAttribute('viewBox', `0 0 ${viewWidth} 120`);
        glyph.style.width = `${viewWidth / 100}em`;
        glyph.style.setProperty('--handwriting-length', `${Math.max(320, width * 5.5)}px`);
        textNode.setAttribute('x', String(viewWidth / 2));
      });
    };

    measureGlyphs();
    document.fonts?.ready.then(measureGlyphs);
    return () => {
      cancelled = true;
    };
  }, [letters.length, reduceMotion, safeText]);

  const textStyle = {
    ...style,
    '--handwriting-duration': `${safeDuration}s`,
    '--handwriting-stagger': `${safeStagger}s`,
    '--handwriting-stroke-width': safeStrokeWidth,
    '--handwriting-stroke': strokeColor,
    '--handwriting-glow': glowColor,
    '--handwriting-glow-peak': `${safeGlowIntensity * 100}%`,
    '--handwriting-glow-rest': `${safeGlowIntensity * 28}%`,
  };

  return (
    <Tag
      {...props}
      ref={rootRef}
      className={`handwriting-text${className ? ` ${className}` : ''}`}
      aria-label={ariaLabel || safeText}
      data-handwriting-state={revealed ? 'visible' : 'hidden'}
      style={textStyle}
    >
      {reduceMotion
        ? safeText
        : letters.map((letter, index) => (
            letter.trim() === ''
              ? <span className="handwriting-text__space" aria-hidden="true" key={`space-${index}`} />
              : (
                  <svg
                    className="handwriting-text__glyph"
                    data-handwriting-glyph
                    key={`${letter}-${index}`}
                    aria-hidden="true"
                    viewBox="0 0 120 120"
                    focusable="false"
                  >
                    <text
                      className="handwriting-text__stroke"
                      x="60"
                      y="99"
                      fontSize="100"
                      textAnchor="middle"
                      style={{ '--handwriting-index': index }}
                    >
                      {letter}
                    </text>
                  </svg>
                )
          ))}
    </Tag>
  );
}
