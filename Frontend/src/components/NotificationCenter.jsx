import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Bell,
  Check,
  CircleAlert,
  CreditCard,
  PackageCheck,
  RefreshCcw,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { normalizeApiError } from '../api/client';
import { customerApi } from '../api/customerApi';
import { adminApi } from '../admin/adminApi';
import './NotificationCenter.css';

const PAGE_SIZE = 8;

function notificationIcon(type = '') {
  const value = type.toLowerCase();
  if (value.includes('ship') || value.includes('deliver')) return Truck;
  if (value.includes('payment') || value.includes('invoice')) return CreditCard;
  if (value.includes('return') || value.includes('exchange') || value.includes('refund')) return RefreshCcw;
  if (value.includes('promo') || value.includes('coupon')) return Tag;
  if (value.includes('order') || value.includes('stock')) return PackageCheck;
  return Bell;
}

function notificationTypeLabel(type = '') {
  return type.replace(/[._-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()) || 'Update';
}

function relativeTime(value) {
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return '';
  const elapsed = Math.max(0, Date.now() - timestamp);
  if (elapsed < 60_000) return 'Just now';
  if (elapsed < 3_600_000) return `${Math.floor(elapsed / 60_000)}m ago`;
  if (elapsed < 86_400_000) return `${Math.floor(elapsed / 3_600_000)}h ago`;
  if (elapsed < 604_800_000) return `${Math.floor(elapsed / 86_400_000)}d ago`;
  return new Date(timestamp).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function groupLabel(value) {
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return 'Earlier';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (timestamp >= today.getTime()) return 'Today';
  if (timestamp >= yesterday.getTime()) return 'Yesterday';
  return 'Earlier';
}

function notificationDestination(notification, scope) {
  const actionUrl = typeof notification.actionUrl === 'string' ? notification.actionUrl : '';
  if (scope === 'customer') {
    if (actionUrl.startsWith('/') && !actionUrl.startsWith('//')) return actionUrl;
    const orderId = notification.relatedOrder?._id || notification.relatedOrder;
    if (orderId && ['order', 'payment', 'shipping', 'refund'].includes(notification.type)) {
      return `/account/orders/${orderId}`;
    }
    if (['return', 'exchange'].includes(notification.type)) return '/account/returns';
    if (notification.type === 'promotion') return '/shop';
    return '/account';
  }
  if (/^\/admin(?:\/|$)/.test(actionUrl)) return actionUrl;

  const type = (notification.type || '').toLowerCase();
  if (type.includes('ship') || type.includes('deliver')) return '/admin/shipping';
  if (type.includes('return') || type.includes('exchange') || type.includes('refund')) return '/admin/aftercare';
  if (type.includes('payment') || type.includes('invoice')) return '/admin/billing/transactions';
  if (type.includes('order')) return '/admin/orders';
  if (type.includes('stock') || type.includes('product')) return '/admin/inventory';
  return '/admin';
}

export default function NotificationCenter({
  scope = 'customer',
  unreadCount = 0,
  onUnreadCountChange,
  countError = '',
}) {
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();
  const panelId = useId();
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState('');
  const [position, setPosition] = useState(null);
  const unread = Math.max(0, Number(unreadCount) || 0);
  const title = 'Notifications';

  const updatePosition = useCallback(() => {
    const anchor = triggerRef.current?.getBoundingClientRect();
    if (!anchor) return;

    const rootStyles = window.getComputedStyle(rootRef.current);
    const readToken = (...names) => names
      .map((name) => rootStyles.getPropertyValue(name).trim())
      .find(Boolean);
    const ink = readToken('--chrome-ink', '--account-ink', '--admin-ink', '--ink') || '#3B2418';
    const width = Math.min(390, window.innerWidth - 32);
    const left = Math.min(
      Math.max(16, anchor.right - width),
      window.innerWidth - width - 16,
    );
    const maxHeight = Math.max(200, Math.min(500, window.innerHeight - 32));
    let top = anchor.bottom + 8;
    if (top + maxHeight > window.innerHeight - 16) {
      top = Math.max(16, anchor.top - maxHeight - 8);
    }
    setPosition({
      left,
      top,
      width,
      maxHeight,
      '--nc-ink': ink,
      '--nc-muted': readToken('--chrome-muted', '--account-muted', '--admin-muted') || `color-mix(in srgb, ${ink} 68%, transparent)`,
      '--nc-panel': readToken('--chrome-surface', '--account-card', '--admin-paper', '--paper') || '#FFFCF7',
      '--nc-border': readToken('--chrome-line', '--account-line', '--admin-line', '--line') || `color-mix(in srgb, ${ink} 18%, transparent)`,
      '--nc-accent': readToken('--chrome-accent', '--account-accent', '--gold') || '#B8955A',
      '--nc-deep': readToken('--chrome-accent', '--account-sidebar-deep', '--admin-maroon') || '#3B2418',
      '--nc-font-family': rootStyles.fontFamily,
    });
  }, []);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = scope === 'admin'
        ? await adminApi.notifications({ page: 1, limit: PAGE_SIZE })
        : await customerApi.notifications({ page: 1, limit: PAGE_SIZE });
      setItems(Array.isArray(result?.notifications) ? result.notifications : []);
    } catch (requestError) {
      setError(normalizeApiError(requestError).message || 'Notifications could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [scope]);

  useEffect(() => {
    if (!isOpen) return undefined;
    updatePosition();

    const closeOnOutsideClick = (event) => {
      if (!rootRef.current?.contains(event.target) && !panelRef.current?.contains(event.target)) {
        setIsOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        triggerRef.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, loadNotifications, updatePosition]);

  const visibleItems = useMemo(
    () => filter === 'unread' ? items.filter((item) => !item.isRead) : items,
    [filter, items],
  );
  const groups = useMemo(() => {
    const grouped = [];
    for (const item of visibleItems) {
      const name = groupLabel(item.createdAt);
      const group = grouped.find((entry) => entry.name === name);
      if (group) group.items.push(item);
      else grouped.push({ name, items: [item] });
    }
    return grouped;
  }, [visibleItems]);

  const notifyParent = (count) => {
    onUnreadCountChange?.(count);
    window.dispatchEvent(new Event(scope === 'admin'
      ? 'nishree:admin-notifications-updated'
      : 'nishree:notifications-updated'));
  };

  const markRead = async (item) => {
    const id = item._id || item.id;
    if (item.isRead) return true;
    if (!id) {
      setError('This notification is missing its identifier and cannot be updated.');
      return false;
    }
    try {
      if (scope === 'admin') await adminApi.markNotificationRead(id);
      else await customerApi.markNotificationRead(id);
      setItems((current) => current.map((entry) => (
        (entry._id || entry.id) === id ? { ...entry, isRead: true } : entry
      )));
      onUnreadCountChange?.(Math.max(0, unread - 1));
      window.dispatchEvent(new Event(scope === 'admin'
        ? 'nishree:admin-notifications-updated'
        : 'nishree:notifications-updated'));
      return true;
    } catch (requestError) {
      setError(`Could not mark this notification as read. ${normalizeApiError(requestError).message}`);
      return false;
    }
  };

  const markAllRead = async () => {
    setError('');
    try {
      if (scope === 'admin') await adminApi.markAllNotificationsRead();
      else await customerApi.markAllNotificationsRead();
      setItems((current) => current.map((item) => ({ ...item, isRead: true })));
      notifyParent(0);
    } catch (requestError) {
      setError(`Could not mark notifications as read. ${normalizeApiError(requestError).message}`);
    }
  };

  const removeNotification = async (item) => {
    const id = item._id || item.id;
    if (!id) return;
    setError('');
    try {
      await customerApi.deleteNotification(id);
      setItems((current) => current.filter((entry) => (entry._id || entry.id) !== id));
      if (!item.isRead) onUnreadCountChange?.(Math.max(0, unread - 1));
      window.dispatchEvent(new Event('nishree:notifications-updated'));
    } catch (requestError) {
      setError(`Could not remove this notification. ${normalizeApiError(requestError).message}`);
    }
  };

  const openNotification = async (item) => {
    const marked = await markRead(item);
    if (!marked) return;
    setIsOpen(false);
    navigate(notificationDestination(item, scope));
  };

  const moveRowFocus = (event) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const rows = [...event.currentTarget.querySelectorAll('[data-nc-row]')];
    if (!rows.length) return;
    const currentIndex = rows.indexOf(document.activeElement);
    let nextIndex = currentIndex;
    if (event.key === 'ArrowDown') nextIndex = Math.min(rows.length - 1, currentIndex + 1);
    if (event.key === 'ArrowUp') nextIndex = Math.max(0, currentIndex - 1);
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = rows.length - 1;
    event.preventDefault();
    rows[nextIndex]?.focus();
  };

  return (
    <>
      <div className={`nishree-notification-center is-${scope}`} ref={rootRef}>
        <button
          ref={triggerRef}
          className="nishree-notification-trigger"
          type="button"
          aria-label={unread ? `${title}, ${unread} unread` : title}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={() => {
            const nextOpen = !isOpen;
            setIsOpen(nextOpen);
            if (nextOpen) {
              updatePosition();
              void loadNotifications();
            }
          }}
        >
          <Bell size={18} strokeWidth={1.7} aria-hidden="true" />
          {unread > 0 && (
            <motion.span
              className="nishree-notification-badge"
              initial={reducedMotion ? false : { scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 520, damping: 30 }}
              aria-hidden="true"
            >
              {unread > 9 ? '9+' : unread}
            </motion.span>
          )}
        </button>
      </div>

      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {isOpen && (
            <motion.div
              ref={panelRef}
              id={panelId}
              className="nishree-notification-panel"
              role="dialog"
              aria-label={title}
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -5, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.985 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              style={position ? {
                left: position.left,
                top: position.top,
                width: position.width,
                maxHeight: position.maxHeight,
              } : { visibility: 'hidden' }}
            >
              <header className="nishree-notification-header">
                <strong>{title}</strong>
                <button
                  type="button"
                  className="nishree-notification-mark-all"
                  onClick={() => void markAllRead()}
                  disabled={unread === 0 || loading}
                >
                  <Check size={14} aria-hidden="true" />
                  Mark all as read
                </button>
              </header>

              <div className="nishree-notification-tabs" role="tablist" aria-label="Filter notifications">
                {['all', 'unread'].map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={filter === value}
                    onClick={() => setFilter(value)}
                  >
                    {value === 'all' ? 'All' : `Unread${unread ? ` ${unread}` : ''}`}
                  </button>
                ))}
              </div>

              {countError && (
                <p className="nishree-notification-inline-error" role="status">
                  Unread count unavailable. {countError}
                </p>
              )}
              {error ? (
                <div className="nishree-notification-state is-error" role="alert">
                  <CircleAlert size={20} aria-hidden="true" />
                  <p>{error}</p>
                  <button type="button" onClick={() => void loadNotifications()}>Try again</button>
                </div>
              ) : loading ? (
                <div className="nishree-notification-skeletons" role="status" aria-label="Loading notifications">
                  {[0, 1, 2].map((row) => (
                    <div className="nishree-notification-skeleton" key={row}>
                      <span />
                      <div><i /><i /><i /></div>
                    </div>
                  ))}
                </div>
              ) : visibleItems.length === 0 ? (
                <div className="nishree-notification-state">
                  <span><Check size={17} aria-hidden="true" /></span>
                  <strong>{filter === 'unread' ? 'No unread notifications' : "You're all caught up"}</strong>
                  <p>New updates will appear here.</p>
                </div>
              ) : (
                <div className="nishree-notification-list-wrap">
                  <ul className="nishree-notification-list" onKeyDown={moveRowFocus} aria-label={title}>
                    {groups.map((group) => (
                      <li className="nishree-notification-group" key={group.name}>
                        <h3>{group.name}</h3>
                        <ul>
                          {group.items.map((item) => {
                            const Icon = notificationIcon(item.type);
                            const itemId = item._id || item.id;
                            const createdAt = new Date(item.createdAt);
                            const dateTime = Number.isFinite(createdAt.getTime()) ? createdAt.toISOString() : undefined;
                            return (
                              <li className={`nishree-notification-item${item.isRead ? '' : ' is-unread'}`} key={itemId}>
                                <button
                                  className="nishree-notification-row"
                                  type="button"
                                  data-nc-row
                                  aria-label={`${item.title}${item.isRead ? '' : ', unread'}, ${relativeTime(item.createdAt)}`}
                                  onClick={() => void openNotification(item)}
                                >
                                  <span className="nishree-notification-icon"><Icon size={16} strokeWidth={1.7} aria-hidden="true" /></span>
                                  <span className="nishree-notification-copy">
                                    <span className="nishree-notification-meta">
                                      <span>{notificationTypeLabel(item.type)}</span>
                                      <time dateTime={dateTime}>{relativeTime(item.createdAt)}</time>
                                    </span>
                                    <strong>{item.title}</strong>
                                    {item.message && <span className="nishree-notification-message">{item.message}</span>}
                                  </span>
                                  {!item.isRead && <span className="nishree-notification-unread-dot" aria-hidden="true" />}
                                </button>
                                {scope === 'customer' && (
                                  <button
                                    className="nishree-notification-remove"
                                    type="button"
                                    aria-label={`Remove notification: ${item.title}`}
                                    onClick={() => void removeNotification(item)}
                                  >
                                    <X size={14} aria-hidden="true" />
                                  </button>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}
