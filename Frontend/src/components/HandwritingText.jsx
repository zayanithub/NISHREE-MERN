import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import useReducedMotionPreference from '../hooks/useReducedMotionPreference';
import './HandwritingText.css';

gsap.registerPlugin(useGSAP);

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const FILL_SETTLE_DURATION = 0.16;

export default function HandwritingText({
  text,
  as = 'span',
  className = '',
  ariaLabel,
  duration = 0.72,
  stagger = 0.22,
  strokeWidth = 1.4,
  strokeColor = '#d2b070',
  glowColor = '#d2b070',
  glowIntensity = 0.55,
  trigger = 'mount',
  once = true,
  onComplete,
  style,
  ...props
}) {
  const rootRef = useRef(null);
  const onCompleteRef = useRef(onComplete);
  const [isInView, setIsInView] = useState(false);
  const [measuredText, setMeasuredText] = useState(null);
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
    onCompleteRef.current = onComplete;
  }, [onComplete]);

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
      setMeasuredText(safeText);
    };

    if (document.fonts?.status === 'loaded' || !document.fonts?.ready) {
      measureGlyphs();
    } else {
      document.fonts.ready.then(measureGlyphs);
    }

    return () => {
      cancelled = true;
    };
  }, [letters.length, reduceMotion, safeText]);

  useGSAP(() => {
    if (!revealed || reduceMotion || measuredText !== safeText) return undefined;
    const root = rootRef.current;
    if (!root) return undefined;

    const strokes = root.querySelectorAll('.handwriting-text__stroke');
    if (!strokes.length) {
      onCompleteRef.current?.();
      return undefined;
    }

    const timeline = gsap.timeline({
      onComplete: () => onCompleteRef.current?.(),
    });

    strokes.forEach((stroke) => {
      const index = Number(stroke.dataset.handwritingIndex) || 0;
      const start = index * safeStagger;

      timeline.fromTo(
        stroke,
        {
          fillOpacity: 0,
          strokeDashoffset: gsap.getProperty(stroke, 'strokeDashoffset'),
          strokeOpacity: 0,
        },
        {
          duration: safeDuration,
          ease: 'power2.inOut',
          fillOpacity: 0.04,
          strokeDashoffset: 0,
          strokeOpacity: 0.9,
        },
        start,
      );
      timeline.to(
        stroke,
        {
          duration: FILL_SETTLE_DURATION,
          ease: 'power1.out',
          fillOpacity: 1,
          strokeOpacity: 0.28,
        },
        start + safeDuration,
      );
    });

    return () => timeline.kill();
  }, {
    dependencies: [measuredText, reduceMotion, revealed, safeDuration, safeStagger, safeText],
    revertOnUpdate: true,
    scope: rootRef,
  });

  const textStyle = {
    ...style,
    '--handwriting-stroke-width': safeStrokeWidth,
    '--handwriting-stroke': strokeColor,
    '--handwriting-glow': glowColor,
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
                      data-handwriting-index={index}
                    >
                      {letter}
                    </text>
                  </svg>
                )
          ))}
    </Tag>
  );
}
