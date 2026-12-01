import { ArrowRight, ChevronLeft, ChevronRight, Gift, LogOut, Menu, X, UserRound } from 'lucide-react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../auth/useAuth';
import { accountNavigation } from '../account/accountNavigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { customerApi } from '../api/customerApi';
import { normalizeApiError } from '../api/client';
import './AccountSections.css';
import '../account/account-design.css';

export default function AccountLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(0);
  const [mobileNavigationPath, setMobileNavigationPath] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [logoutDialogClosing, setLogoutDialogClosing] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const mobileMenuToggleRef = useRef(null);
  const logoutCancelRef = useRef(null);
  const logoutReturnFocusRef = useRef(null);
  const logoutCloseTimerRef = useRef(null);
  const isDashboard = location.pathname.replace(/\/+$/, '') === '/account';
  const isWishlistPage = location.pathname === '/account/wishlist';
  const isAddressesPage = location.pathname === '/account/addresses';
  const mobileNavigationOpen = mobileNavigationPath === location.pathname;
  const mobileBreakpoint = 1023;

  const dismissLogoutDialog = useCallback(() => {
    if (!logoutDialogOpen || logoutDialogClosing) return;
    setLogoutDialogClosing(true);
    window.clearTimeout(logoutCloseTimerRef.current);
    logoutCloseTimerRef.current = window.setTimeout(() => {
      setLogoutDialogOpen(false);
      setLogoutDialogClosing(false);
      const returnTarget = logoutReturnFocusRef.current?.isConnected
        ? logoutReturnFocusRef.current
        : mobileMenuToggleRef.current;
      returnTarget?.focus({ preventScroll: true });
    }, 180);
  }, [logoutDialogClosing, logoutDialogOpen]);

  useEffect(() => {
    if (!mobileNavigationOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const closeOnResize = () => {
      if (!window.matchMedia(`(max-width: ${mobileBreakpoint}px)`).matches) setMobileNavigationPath('');
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setMobileNavigationPath('');
        mobileMenuToggleRef.current?.focus({ preventScroll: true });
      }
    };
    window.addEventListener('resize', closeOnResize);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('resize', closeOnResize);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [mobileBreakpoint, mobileNavigationOpen]);

  useEffect(() => {
    if (!mobileNavigationOpen) return undefined;
    const frame = window.requestAnimationFrame(() => {
      document.querySelector('#account-dashboard-navigation .account-route-navigation a')?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [mobileNavigationOpen]);

  useEffect(() => {
    if (!logoutDialogOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const frame = window.requestAnimationFrame(() => logoutCancelRef.current?.focus({ preventScroll: true }));
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') dismissLogoutDialog();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.cancelAnimationFrame(frame);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [logoutDialogOpen, dismissLogoutDialog]);

  useEffect(() => () => window.clearTimeout(logoutCloseTimerRef.current), []);

  useEffect(() => {
    let active = true;
    const refreshUnreadCount = async () => {
      try {
        const result = await customerApi.notifications({ page: 1, limit: 1, isRead: false });
        if (active) setUnreadCount(result.pagination?.total || 0);
      } catch (error) {
        if (active) {
          setUnreadCount(0);
          toast.error(`Notification count could not be loaded. ${normalizeApiError(error).message}`);
        }
      }
    };
    const onNotificationsUpdated = () => { void refreshUnreadCount(); };
    window.addEventListener('nishree:notifications-updated', onNotificationsUpdated);
    void refreshUnreadCount();
    return () => {
      active = false;
      window.removeEventListener('nishree:notifications-updated', onNotificationsUpdated);
    };
  }, []);

  const trapMobileNavigationFocus = (event) => {
    if (!mobileNavigationOpen || event.key !== 'Tab') return;
    const focusable = event.currentTarget.querySelectorAll('a[href], button:not(:disabled)');
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  };

  const closeMobileNavigation = () => {
    if (!mobileNavigationOpen) return;
    setMobileNavigationPath('');
    window.requestAnimationFrame(() => mobileMenuToggleRef.current?.focus({ preventScroll: true }));
  };

  const requestLogout = (event) => {
    logoutReturnFocusRef.current = event?.currentTarget;
    window.clearTimeout(logoutCloseTimerRef.current);
    setLogoutDialogClosing(false);
    setLogoutDialogOpen(true);
  };

  const closeLogoutDialog = dismissLogoutDialog;

  const trapLogoutDialogFocus = (event) => {
    if (!logoutDialogOpen || event.key !== 'Tab') return;
    const focusable = event.currentTarget.querySelectorAll('button:not(:disabled)');
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  };

  const signOut = async () => {
    if (logoutBusy) return;
    setLogoutBusy(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch {
      toast.error('You have been signed out on this device, but the server could not confirm the session cleanup.');
      navigate('/login', { replace: true });
    } finally {
      setLogoutBusy(false);
    }
  };

  return (
    <div className={`account-route-page${isDashboard ? ' is-dashboard-page' : ''}`}>
      <div className={`account-route-layout${sidebarCollapsed ? ' is-sidebar-collapsed' : ''}`}>
        <div className="account-dashboard-mobilebar">
          <button
            ref={mobileMenuToggleRef}
            type="button"
            className="account-dashboard-menu-toggle"
            aria-expanded={mobileNavigationOpen}
            aria-controls="account-dashboard-navigation"
            onClick={() => setMobileNavigationPath((path) => path === location.pathname ? '' : location.pathname)}
          >
            {mobileNavigationOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
            <span>{mobileNavigationOpen ? 'Close menu' : 'Account menu'}</span>
          </button>
          <span className="account-dashboard-mobile-title">MY NISHREE</span>
        </div>
        {mobileNavigationOpen && (
          <button
            type="button"
            className="account-dashboard-scrim"
            aria-label="Close account navigation"
            onClick={closeMobileNavigation}
          />
        )}
        <aside
          id="account-dashboard-navigation"
          className={`account-route-sidebar is-mobile-sidebar${mobileNavigationOpen ? ' is-open' : ''}`}
          aria-label="Account profile and navigation"
          onKeyDown={trapMobileNavigationFocus}
        >
          <button
            type="button"
            className="account-sidebar-collapse"
            aria-label={sidebarCollapsed ? 'Expand account navigation' : 'Collapse account navigation'}
            aria-expanded={!sidebarCollapsed}
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
          >
            {sidebarCollapsed ? <ChevronRight size={17} aria-hidden="true" /> : <ChevronLeft size={17} aria-hidden="true" />}
          </button>
          <div className="account-route-profile">
            <span className="account-route-avatar">
              {user?.profileImage
                ? <img src={user.profileImage} alt="" />
                : user?.name?.trim()?.slice(0, 1)?.toUpperCase() || <UserRound size={22} aria-hidden="true" />}
            </span>
            <div className="account-route-profile-copy">
              <strong>{user?.name || 'Your account'}</strong>
              {user?.email && <span>{user.email}</span>}
            </div>
          </div>
          <span className="account-dashboard-nav-label">YOUR ACCOUNT</span>
          <nav className="account-route-navigation" aria-label="Account sections">
            {accountNavigation.map(({ to, label, Icon, end }) => (
              <NavLink key={to} to={to} end={end} title={sidebarCollapsed ? label : undefined} aria-label={label} className={({ isActive }) => isActive ? 'is-active' : undefined} onClick={closeMobileNavigation}>
                <Icon size={17} aria-hidden="true" /><span className="account-nav-text">{label}</span>
                {label === 'Notifications' && unreadCount > 0 && <span className="account-nav-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>}
              </NavLink>
            ))}
          </nav>
          <div className="account-dashboard-sidebar-bottom">
            <div className="account-dashboard-sidebar-promo">
              <span className="account-support-illustration"><Gift size={19} strokeWidth={1.6} aria-hidden="true" /></span>
              <div><strong>Have a question?</strong><small>We're here to help!</small></div>
              <NavLink to="/account/support" title={sidebarCollapsed ? 'Contact support' : undefined} onClick={closeMobileNavigation}><span className="account-sidebar-action-text">Contact support</span> <ArrowRight size={14} aria-hidden="true" /></NavLink>
            </div>
            <button className="account-route-logout" type="button" title={sidebarCollapsed ? 'Logout' : undefined} onClick={requestLogout}><LogOut size={16} aria-hidden="true" /><span className="account-sidebar-action-text">Logout</span></button>
            <NavLink className="account-route-shopping" to="/product_hub" title={sidebarCollapsed ? 'Back to Product Hub' : undefined}><ArrowRight size={16} aria-hidden="true" /><span className="account-sidebar-action-text">Back to Product Hub</span></NavLink>
          </div>
        </aside>
        <div className={`account-route-content${isWishlistPage ? ' is-wishlist-account-content' : ''}${isAddressesPage ? ' is-addresses-account-content' : ''}`} key={location.pathname}><Outlet /></div>
      </div>
      {logoutDialogOpen && (
        <div
          className={`account-dialog-backdrop${logoutDialogClosing ? ' is-closing' : ''}`}
          onMouseDown={(event) => { if (event.target === event.currentTarget) closeLogoutDialog(); }}
        >
          <section
            className={`account-logout-dialog${logoutDialogClosing ? ' is-closing' : ''}`}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="account-logout-title"
            aria-describedby="account-logout-description"
            onKeyDown={trapLogoutDialogFocus}
          >
            <span className="account-logout-dialog-icon"><LogOut size={20} aria-hidden="true" /></span>
            <span className="eyebrow">NISHREE ATTIRE</span>
            <h2 id="account-logout-title">Log out of your account?</h2>
            <p id="account-logout-description">You can sign back in any time to continue your shopping journey.</p>
            <div className="account-logout-dialog-actions">
              <button ref={logoutCancelRef} type="button" className="account-logout-cancel" onClick={closeLogoutDialog}>Stay signed in</button>
              <button type="button" className="account-logout-confirm" onClick={() => void signOut()} disabled={logoutBusy}>
                {logoutBusy ? 'Signing out...' : 'Log out'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
