import { useEffect, useRef } from 'react';
import {
  animate,
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from 'framer-motion';
import { useTheme } from '../theme/ThemeContext';
import './AnimatedStats.css';

const ENTRANCES = {
  blur: {
    hidden: { opacity: 0, y: 8, filter: 'blur(8px)' },
    visible: { opacity: 1, y: 0, filter: 'blur(0px)' },
  },
  slide: {
    hidden: { opacity: 0, y: 18 },
    visible: { opacity: 1, y: 0 },
  },
  fade: {
    hidden: { opacity: 0 },
    visible: { opacity: 1 },
  },
  scale: {
    hidden: { opacity: 0, scale: 0.9 },
    visible: { opacity: 1, scale: 1 },
  },
};

function cssValue(value) {
  return typeof value === 'number' ? `${value}px` : value;
}

function StatItem({
  stat,
  index,
  countDuration,
  staggerDelay,
  animation,
  animationDuration,
  reduceMotion,
}) {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, amount: 0.45 });
  const rawNumber = String(stat.number ?? '');
  const parsedNumber = Number(rawNumber.replace(/,/g, ''));
  const isNumeric = rawNumber.trim() !== '' && Number.isFinite(parsedNumber);
  const decimalPlaces = Math.min(6, rawNumber.split('.')[1]?.length || 0);
  const formatter = new Intl.NumberFormat(undefined, {
    minimumFractionDigits: decimalPlaces,
    maximumFractionDigits: decimalPlaces,
  });
  const count = useMotionValue(reduceMotion && isNumeric ? parsedNumber : 0);
  const displayNumber = useTransform(count, (value) => formatter.format(value));
  const entrance = ENTRANCES[animation] || ENTRANCES.fade;

  useEffect(() => {
    if (!isNumeric) return undefined;
    if (reduceMotion) {
      count.set(parsedNumber);
      return undefined;
    }
    if (!isInView) return undefined;

    const controls = animate(count, parsedNumber, {
      duration: countDuration,
      delay: index * staggerDelay,
      ease: 'easeOut',
    });
    return () => controls.stop();
  }, [count, countDuration, index, isInView, isNumeric, parsedNumber, reduceMotion, staggerDelay]);

  return (
    <motion.article
      ref={ref}
      className="animated-stats__item"
      role="listitem"
      aria-label={`${rawNumber}${stat.suffix || ''} ${stat.label}`}
      initial={reduceMotion ? false : 'hidden'}
      animate={reduceMotion || isInView ? 'visible' : 'hidden'}
      variants={entrance}
      transition={{
        duration: animationDuration,
        delay: reduceMotion ? 0 : index * staggerDelay,
        ease: [0.22, 1, 0.36, 1],
      }}
    >
      <span className="animated-stats__value">
        {isNumeric ? <motion.span>{displayNumber}</motion.span> : rawNumber}
        {stat.suffix && <span className="animated-stats__suffix">{stat.suffix}</span>}
      </span>
      <span className="animated-stats__label">{stat.label}</span>
    </motion.article>
  );
}

export function AnimatedStats({
  stats = [],
  layout = '1x4',
  countDuration = 1.4,
  staggerDelay = 0.12,
  animation = 'fade',
  animationDuration = 0.6,
  useCustomColors = false,
  customColors = {},
  numberFontSize = 'clamp(2.2rem, 4.7vw, 3.65rem)',
  labelFontSize = '0.68rem',
  gap = 'clamp(10px, 2.8vw, 30px)',
  padding = '20px 0',
  cornerRadius = 0,
  ariaLabel = 'Key figures',
  className = '',
}) {
  const { theme } = useTheme();
  const reduceMotion = Boolean(useReducedMotion());

  if (!stats.length) return null;

  const style = {
    '--ast-gap': cssValue(gap),
    '--ast-padding': cssValue(padding),
    '--ast-radius': cssValue(cornerRadius),
    '--ast-number-size': cssValue(numberFontSize),
    '--ast-label-size': cssValue(labelFontSize),
  };

  if (useCustomColors) {
    if (customColors.number) style['--ast-number-color'] = customColors.number;
    if (customColors.label) style['--ast-label-color'] = customColors.label;
    if (customColors.accent) style['--ast-accent-color'] = customColors.accent;
    if (customColors.divider) style['--ast-divider-color'] = customColors.divider;
    if (customColors.surface) style['--ast-surface-color'] = customColors.surface;
  }

  return (
    <section
      className={`animated-stats animated-stats--${layout} animated-stats--items-${stats.length} animated-stats--${theme} ${className}`}
      style={style}
      aria-label={ariaLabel}
      role="list"
    >
      {stats.map((stat, index) => (
        <StatItem
          key={`${stat.label}-${index}`}
          stat={stat}
          index={index}
          countDuration={countDuration}
          staggerDelay={staggerDelay}
          animation={animation}
          animationDuration={animationDuration}
          reduceMotion={reduceMotion}
        />
      ))}
    </section>
  );
}

export default AnimatedStats;
