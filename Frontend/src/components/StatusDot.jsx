import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import './StatusDot.css';

const PALETTES = {
  dark: {
    text: '#F5F4F1',
    muted: 'rgba(245, 244, 241, .56)',
    ring: '#0A0A0A',
    online: '#5BD68A',
    away: '#F2A841',
    busy: '#FF7A6B',
    offline: 'rgba(245, 244, 241, .38)',
    live: '#FF5A4E',
  },
  light: {
    text: '#0A0A0A',
    muted: 'rgba(10, 10, 10, .56)',
    ring: '#FFFFFF',
    online: '#16A34A',
    away: '#D98A1C',
    busy: '#E5484D',
    offline: 'rgba(10, 10, 10, .3)',
    live: '#E5342A',
  },
};

const SIZES = {
  sm: { dot: 8, font: 12.5, gap: 6, ring: 2 },
  md: { dot: 10, font: 13.5, gap: 7, ring: 2.5 },
  lg: { dot: 12, font: 15, gap: 8, ring: 3 },
};

const STATUS_LABELS = {
  online: 'Online',
  away: 'Away',
  busy: 'Busy',
  offline: 'Offline',
  live: 'Live',
};

const PLACEMENTS = {
  'top-right': { top: 0, right: 0, transform: 'translate(15%, -15%)' },
  'bottom-right': { right: 0, bottom: 0, transform: 'translate(15%, 15%)' },
  'top-left': { top: 0, left: 0, transform: 'translate(-15%, -15%)' },
  'bottom-left': { bottom: 0, left: 0, transform: 'translate(-15%, 15%)' },
};

function StatusIndicator({ color, size, ringWidth, pulse, ringColor, reduceMotion, status }) {
  return (
    <span
      className="status-dot__stack"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {pulse && !reduceMotion && (
        <motion.span
          className="status-dot__pulse"
          style={{ backgroundColor: color }}
          initial={{ scale: 1, opacity: 0.55 }}
          animate={{ scale: 2.6, opacity: 0 }}
          transition={{
            duration: status === 'live' ? 1.1 : 1.8,
            repeat: Infinity,
            ease: 'easeOut',
          }}
        />
      )}
      <AnimatePresence initial={false} mode="sync">
        <motion.span
          key={`${status}-${color}`}
          className="status-dot__core"
          style={{
            backgroundColor: color,
            boxShadow: ringColor ? `0 0 0 ${ringWidth}px ${ringColor}` : undefined,
          }}
          initial={reduceMotion ? { opacity: 0 } : { scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.12 } }}
          transition={reduceMotion
            ? { opacity: { duration: 0.16, ease: 'easeOut' }, scale: { duration: 0 } }
            : { type: 'spring', stiffness: 520, damping: 22 }}
        />
      </AnimatePresence>
    </span>
  );
}

export function StatusDot({
  status = 'online',
  label,
  showLabel = false,
  pulse,
  size = 'md',
  theme = 'dark',
  color,
  children,
  placement = 'bottom-right',
  ringColor,
  className = '',
}) {
  const reduceMotion = Boolean(useReducedMotion());
  const palette = PALETTES[theme] || PALETTES.dark;
  const dimensions = SIZES[size] || SIZES.md;
  const resolvedStatus = STATUS_LABELS[status] ? status : 'online';
  const resolvedColor = color || palette[resolvedStatus];
  const resolvedLabel = label ?? STATUS_LABELS[resolvedStatus];
  const shouldPulse = pulse ?? (resolvedStatus === 'online' || resolvedStatus === 'live');
  const rootClassName = ['status-dot', className].filter(Boolean).join(' ');

  if (children !== undefined && children !== null) {
    return (
      <span className={`status-dot-avatar ${className}`.trim()}>
        {children}
        <span
          className="status-dot-avatar__indicator"
          style={PLACEMENTS[placement] || PLACEMENTS['bottom-right']}
        >
          <StatusIndicator
            color={resolvedColor}
            size={dimensions.dot + 2}
            ringWidth={dimensions.ring}
            pulse={shouldPulse}
            ringColor={ringColor ?? palette.ring}
            reduceMotion={reduceMotion}
            status={resolvedStatus}
          />
        </span>
        <span className="status-dot__sr-only">{resolvedLabel}</span>
      </span>
    );
  }

  return (
    <span
      className={rootClassName}
      role={showLabel ? undefined : 'img'}
      aria-label={showLabel ? undefined : resolvedLabel}
      style={{
        gap: dimensions.gap,
        fontFamily: 'Inter, var(--sans, "DM Sans Variable"), sans-serif',
      }}
    >
      <StatusIndicator
        color={resolvedColor}
        size={dimensions.dot}
        ringWidth={dimensions.ring}
        pulse={shouldPulse}
        reduceMotion={reduceMotion}
        status={resolvedStatus}
      />
      {showLabel && (
        <span
          className="status-dot__label"
          style={{
            color: resolvedStatus === 'offline' ? palette.muted : palette.text,
            fontSize: dimensions.font,
          }}
        >
          {resolvedLabel}
        </span>
      )}
    </span>
  );
}

export default StatusDot;
