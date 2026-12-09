import { useEffect, useState } from 'react';
import { ArrowUpRight, Copy, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import './CountdownSaleBanner.css';

const units = [
  { label: 'd', seconds: 86400 },
  { label: 'h', seconds: 3600 },
  { label: 'm', seconds: 60 },
  { label: 's', seconds: 1 },
];

function CountdownUnit({ value, label }) {
  return (
    <span className="countdown-sale-unit">
      <strong>{String(value).padStart(2, '0')}</strong>
      <span>{label}</span>
    </span>
  );
}

export default function CountdownSaleBanner({
  enabled = false,
  title = '',
  message = '',
  endsAt = '',
  endedMessage = 'This offer has ended.',
  code = '',
  actionLabel = '',
  actionHref = '',
  preview = false,
  dismissible = true,
}) {
  const [now, setNow] = useState(null);
  const [dismissedKey, setDismissedKey] = useState(null);
  const endTime = Date.parse(endsAt);
  const bannerKey = `${title}:${endsAt}`;
  const isOpen = dismissedKey !== bannerKey;
  const remaining = Number.isFinite(endTime) && now !== null
    ? Math.max(0, endTime - now)
    : null;

  useEffect(() => {
    if (!Number.isFinite(endTime)) {
      return undefined;
    }

    const updateRemaining = () => setNow(Date.now());
    const firstUpdate = window.setTimeout(updateRemaining, 0);
    const timer = window.setInterval(updateRemaining, 1000);
    return () => {
      window.clearTimeout(firstUpdate);
      window.clearInterval(timer);
    };
  }, [endTime]);

  const copyCode = async () => {
    if (!navigator.clipboard?.writeText) {
      toast.error('Copying offer codes is not available in this browser.');
      return;
    }
    try {
      await navigator.clipboard.writeText(code);
      toast.success('Offer code copied.');
    } catch (error) {
      console.error('Offer code could not be copied:', error);
      toast.error('Offer code could not be copied.');
    }
  };

  if ((!enabled && !preview) || !title.trim() || !message.trim() || (!preview && !Number.isFinite(endTime))) {
    return null;
  }

  const hasEnded = remaining === 0;
  const secondsRemaining = remaining === null ? null : Math.floor(remaining / 1000);
  const action = actionHref && actionLabel;

  return (
    <div
      className={`countdown-sale-collapse${isOpen ? '' : ' is-closed'}`}
      aria-hidden={!isOpen}
      inert={!isOpen}
    >
      <aside className="countdown-sale-banner" role="region" aria-label={title}>
        <div className="countdown-sale-content">
          <p className="countdown-sale-copy">
            <strong>{title}</strong>
            <span>{hasEnded ? endedMessage : message}</span>
          </p>

          {!hasEnded && (
            <div className="countdown-sale-timer" role="timer" aria-label="Offer time remaining" aria-live="off">
              {units.map(({ label, seconds }) => (
                <CountdownUnit
                  key={label}
                  label={label}
                  value={secondsRemaining === null ? '--' : Math.floor(secondsRemaining / seconds) % (label === 'd' ? 1000 : 60)}
                />
              ))}
            </div>
          )}

          {!hasEnded && code && (
            <button className="countdown-sale-code" type="button" onClick={copyCode} aria-label={`Copy offer code ${code}`}>
              <span>{code}</span>
              <Copy size={13} aria-hidden="true" />
            </button>
          )}

          {!hasEnded && action && (
            actionHref.startsWith('/')
              ? <Link className="countdown-sale-action" to={actionHref}>{actionLabel}<ArrowUpRight size={14} aria-hidden="true" /></Link>
              : <a className="countdown-sale-action" href={actionHref} target="_blank" rel="noopener noreferrer">{actionLabel}<ArrowUpRight size={14} aria-hidden="true" /></a>
          )}

          {dismissible && (
            <button
              className="countdown-sale-dismiss"
              type="button"
              aria-label="Dismiss sale banner"
              onClick={() => setDismissedKey(bannerKey)}
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}
