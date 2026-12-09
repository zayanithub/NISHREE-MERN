import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  ArrowRight,
  Heart,
  LogOut,
  LoaderCircle,
  Menu,
  Search,
  ShoppingBag,
  Truck,
  UserRound,
  X,
} from 'lucide-react';
import {
  Link,
  NavLink,
  useLocation,
  useNavigate,
} from 'react-router-dom';

import { useAuth } from '../auth/useAuth';
import { useCart } from '../cart/useCart';
import { customerApi } from '../api/customerApi';
import { normalizeApiError } from '../api/client';
import { catalogApi } from '../api/catalogApi';
import companyLogo from '../assets/Nishree Attire Navbar Logo.png';
import ResponsiveImage from './ResponsiveImage';
import { ThemeToggle } from '../theme/ThemeContext';
import CountdownSaleBanner from './CountdownSaleBanner';
import NotificationCenter from './NotificationCenter';
import { useStoreSettings } from '../settings/useStoreSettings';
import { formatPrice } from '../utils/format';
import { currentCouponOffers } from '../utils/couponOffers';
import { toast } from 'sonner';

import './SiteHeader.css';

/* -------------------------------------------------------------------------- */
/* Announcement bar                                                           */
/* -------------------------------------------------------------------------- */

function AnnouncementBar() {
  const [couponMessage, setCouponMessage] = useState('Discover current offers');
  const [isVisible, setIsVisible] = useState(true);
  const [isDismissing, setIsDismissing] = useState(false);
  const dismissTimerRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    catalogApi.offers(controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return;
        const [offer] = currentCouponOffers(response?.offers);
        if (!offer) return;
        const discount = offer.discountType === 'percentage'
          ? `${offer.discountValue}% off`
          : `${formatPrice(offer.discountValue)} off`;
        setCouponMessage(offer.code ? `${offer.code} · ${discount}` : discount);
      })
      .catch((error) => {
        const cancelled = controller.signal.aborted
          || error?.name === 'CanceledError'
          || error?.name === 'AbortError'
          || error?.code === 'ERR_CANCELED';
        if (!cancelled) setCouponMessage('See the latest offers');
      });
    return () => {
      controller.abort();
    };
  }, []);

  useEffect(() => () => window.clearTimeout(dismissTimerRef.current), []);

  if (!isVisible) return null;
  return (
    <aside
      className={`announcement-bar${isDismissing ? ' is-dismissing' : ''}`}
      aria-label="Store announcements"
    >
      <div className="announcement-content">
        <span className="announcement-shipping">
          <Truck className="announcement-truck" size={14} strokeWidth={1.6} aria-hidden="true" />
          <span>Free shipping over <strong>₹1,999</strong></span>
        </span>
        <Link to="/shop" className="announcement-coupon" title={couponMessage} aria-label="Explore current offers">
          <span className="announcement-coupon-copy">{couponMessage}</span>
          <span className="announcement-link-cue"><ArrowRight size={13} aria-hidden="true" /></span>
        </Link>
        <div className="announcement-actions">
          <Link to="/contact" className="announcement-help">Need help?</Link>
          <span className="announcement-currency">INR ₹</span>
          <button
            className="announcement-close"
            type="button"
            aria-label="Close announcement bar"
            disabled={isDismissing}
            onClick={() => {
              setIsDismissing(true);
              dismissTimerRef.current = window.setTimeout(() => setIsVisible(false), 200);
            }}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
}

/* -------------------------------------------------------------------------- */
/* Main site header                                                           */
/* -------------------------------------------------------------------------- */

export default function SiteHeader() {
  const [scrolled, setScrolled] = useState(
    () => typeof window !== 'undefined' && window.scrollY > 20,
  );
  const [openPanel, setOpenPanel] = useState(null);
  const [profileLocationKey, setProfileLocationKey] = useState(null);
  const [logoutConfirmation, setLogoutConfirmation] = useState(null);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [notificationUnreadCount, setNotificationUnreadCount] = useState(0);
  const [notificationCountError, setNotificationCountError] = useState('');

  const menuToggleRef = useRef(null);
  const accountTriggerRef = useRef(null);
  const accountPopoverRef = useRef(null);
  const profileLogoutRef = useRef(null);
  const mobileLogoutRef = useRef(null);
  const logoutCancelRef = useRef(null);
  const firstMobileLinkRef = useRef(null);
  const searchToggleRef = useRef(null);
  const searchInputRef = useRef(null);
  const headerRef = useRef(null);

  const { user, logout } = useAuth();
  const { itemCount } = useCart();
  const { countdownSaleBanner } = useStoreSettings();
  const location = useLocation();
  const navigate = useNavigate();

  const menuOpen = (
    openPanel?.name === 'menu'
    && openPanel.locationKey === location.key
  );
  const searchOpen = (
    openPanel?.name === 'search'
    && openPanel.locationKey === location.key
  );
  const profileOpen = profileLocationKey === location.key;
  const logoutConfirmationSource = logoutConfirmation?.locationKey === location.key
    ? logoutConfirmation.source
    : null;

  const onHome = (
    location.pathname === '/'
    || location.pathname === '/home'
  );
  const accountTo = user ? '/account' : '/login';
  const isCustomerLoggedIn = Boolean(user);
  const accountRoute = location.pathname === '/account'
    || location.pathname.startsWith('/account/')
    || location.pathname === '/login';
  const showLogoutAction = Boolean((user || logoutBusy) && accountRoute);

  useEffect(() => {
    if (!isCustomerLoggedIn) return undefined;
    let active = true;
    const refreshNotificationCount = async () => {
      try {
        const result = await customerApi.notifications({ page: 1, limit: 1, isRead: false });
        if (active) {
          setNotificationUnreadCount(Number(result.pagination?.total) || 0);
          setNotificationCountError('');
        }
      } catch (error) {
        if (active) {
          setNotificationUnreadCount(0);
          setNotificationCountError(normalizeApiError(error).message);
        }
      }
    };
    const onNotificationsUpdated = () => { void refreshNotificationCount(); };
    window.addEventListener('nishree:notifications-updated', onNotificationsUpdated);
    void refreshNotificationCount();
    return () => {
      active = false;
      window.removeEventListener('nishree:notifications-updated', onNotificationsUpdated);
    };
  }, [isCustomerLoggedIn]);

  useLayoutEffect(() => {
    const header = headerRef.current;
    if (!header) return undefined;

    let previousHeight;
    const updateHeaderHeight = (entry) => {
      const borderBox = Array.isArray(entry.borderBoxSize)
        ? entry.borderBoxSize[0]
        : entry.borderBoxSize;
      const height = borderBox?.blockSize ?? entry.contentRect.height;
      const roundedHeight = Math.round(height * 100) / 100;
      if (!Number.isFinite(height) || roundedHeight === previousHeight) return;
      previousHeight = roundedHeight;
      document.documentElement.style.setProperty(
        '--site-chrome-height',
        `${roundedHeight}px`,
      );
    };

    const observer = new ResizeObserver(([entry]) => updateHeaderHeight(entry));
    observer.observe(header);

    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty('--site-chrome-height');
    };
  }, []);

  // Update the header's transparent/solid state without redundant renders.
  useEffect(() => {
    const updateScrollState = () => {
      const nextScrolled = window.scrollY > 20;
      setScrolled((current) => (
        current === nextScrolled ? current : nextScrolled
      ));
    };

    updateScrollState();
    window.addEventListener('scroll', updateScrollState, { passive: true });

    return () => {
      window.removeEventListener('scroll', updateScrollState);
    };
  }, []);

  // Move keyboard focus into an opened mobile menu.
  useEffect(() => {
    if (menuOpen) {
      firstMobileLinkRef.current?.focus({ preventScroll: true });
    }
  }, [menuOpen]);

  // Move keyboard focus into the search field when search opens.
  useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus({ preventScroll: true });
    }
  }, [searchOpen]);

  // Close panels when browser history navigation occurs.
  useEffect(() => {
    const closePanels = () => setOpenPanel(null);
    window.addEventListener('popstate', closePanels);

    return () => window.removeEventListener('popstate', closePanels);
  }, []);

  useEffect(() => {
    if (!profileOpen) return undefined;
    if (logoutConfirmationSource !== 'profile') {
      profileLogoutRef.current?.focus({ preventScroll: true });
    }
    const closeOnOutsideClick = (event) => {
      if (!accountPopoverRef.current?.contains(event.target)) {
        setProfileLocationKey(null);
        setLogoutConfirmation(null);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape' || logoutConfirmationSource === 'profile') return;
      setProfileLocationKey(null);
      setLogoutConfirmation(null);
      accountTriggerRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [logoutConfirmationSource, profileOpen]);

  useEffect(() => {
    if (!logoutConfirmationSource) return undefined;
    const focusFrame = window.requestAnimationFrame(() => logoutCancelRef.current?.focus({ preventScroll: true }));
    const closeConfirmationOnEscape = (event) => {
      if (event.key !== 'Escape' || logoutBusy) return;
      event.preventDefault();
      const returnTarget = logoutConfirmationSource === 'profile'
        ? profileLogoutRef.current
        : mobileLogoutRef.current;
      setLogoutConfirmation(null);
      window.requestAnimationFrame(() => returnTarget?.focus({ preventScroll: true }));
    };
    document.addEventListener('keydown', closeConfirmationOnEscape);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener('keydown', closeConfirmationOnEscape);
    };
  }, [location.key, logoutBusy, logoutConfirmationSource]);

  const requestLogoutConfirmation = (event, source) => {
    event.preventDefault();
    setLogoutConfirmation({ source, locationKey: location.key });
  };

  const cancelLogoutConfirmation = () => {
    const returnTarget = logoutConfirmationSource === 'profile'
      ? profileLogoutRef.current
      : mobileLogoutRef.current;
    setLogoutConfirmation(null);
    window.requestAnimationFrame(() => returnTarget?.focus({ preventScroll: true }));
  };

  const signOut = async () => {
    if (logoutBusy) return;
    setLogoutBusy(true);
    try {
      await logout();
    } catch (error) {
      toast.error(error.response?.data?.message || 'You are signed out, but we could not confirm the server session ended.');
    } finally {
      setLogoutBusy(false);
      setLogoutConfirmation(null);
      setProfileLocationKey(null);
      setOpenPanel(null);
      navigate('/login', { replace: true });
    }
  };

  // Escape closes whichever header panel is open and restores focus.
  useEffect(() => {
    if (!menuOpen && !searchOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      if (logoutConfirmationSource === 'mobile') return;

      setLogoutConfirmation(null);
      setOpenPanel(null);

      if (searchOpen) {
        searchToggleRef.current?.focus({ preventScroll: true });
      } else if (menuOpen) {
        menuToggleRef.current?.focus({ preventScroll: true });
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [logoutConfirmationSource, menuOpen, searchOpen]);

  const submitSearch = useCallback((event) => {
    event.preventDefault();
    const term = search.trim();
    setOpenPanel(null);

    navigate(
      term ? `/shop?search=${encodeURIComponent(term)}` : '/shop',
    );
  }, [navigate, search]);

  const toggleMenu = () => {
    if (menuOpen) setLogoutConfirmation(null);
    setOpenPanel((current) => (
      current?.name === 'menu'
      && current.locationKey === location.key
        ? null
        : { name: 'menu', locationKey: location.key }
    ));
  };

  const toggleSearch = () => {
    setOpenPanel((current) => (
      current?.name === 'search'
      && current.locationKey === location.key
        ? null
        : { name: 'search', locationKey: location.key }
    ));
  };

  const closeMobileMenu = () => {
    setLogoutConfirmation(null);
    setOpenPanel(null);
    menuToggleRef.current?.focus({ preventScroll: true });
  };

  const closeSearch = () => {
    setOpenPanel(null);
    searchToggleRef.current?.focus({ preventScroll: true });
  };

  return (
    <header
      ref={headerRef}
      className={[
        'site-chrome',
        onHome ? 'is-home-page' : '',
        onHome && !scrolled ? 'is-at-top' : 'is-solid',
        menuOpen ? 'has-open-mobile-menu' : '',
        searchOpen ? 'has-open-search' : '',
        showLogoutAction ? 'has-account-logout' : '',
      ].filter(Boolean).join(' ')}
    >
      <CountdownSaleBanner {...countdownSaleBanner} />
      <AnnouncementBar />

      <div className="nav-shell">
        <button
          ref={menuToggleRef}
          className="icon-button mobile-menu-toggle"
          type="button"
          onClick={toggleMenu}
          aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
          aria-expanded={menuOpen}
          aria-controls="mobile-navigation"
        >
          {menuOpen
            ? <X size={21} aria-hidden="true" />
            : <Menu size={21} aria-hidden="true" />}
        </button>

        <Link
          to="/"
          className="brand-mark"
          aria-label="Nishree Attire home"
        >
          <ResponsiveImage
            src={companyLogo}
            responsiveKey="/assets/Nishree Attire Navbar Logo.png"
            pictureClassName="brand-mark-image"
            alt="Nishree Attire"
            width="144"
            height="144"
            sizes="128px"
            fetchPriority="high"
            decoding="async"
          />
        </Link>

        <nav className="desktop-navigation" aria-label="Main navigation">
          <NavLink to="/shop">Collection</NavLink>
          <NavLink to="/new-arrivals">New arrivals</NavLink>
          <NavLink to="/about">Our story</NavLink>
          <NavLink to="/blogs">Journal</NavLink>
          <NavLink to="/contact">Contact</NavLink>
        </nav>

        <div className="nav-actions">
          <button
            ref={searchToggleRef}
            className="icon-button search-toggle"
            type="button"
            onClick={toggleSearch}
            aria-label={searchOpen ? 'Close search' : 'Search the collection'}
            aria-expanded={searchOpen}
            aria-controls="header-search"
          >
            {searchOpen
              ? <X size={19} aria-hidden="true" />
              : <Search size={19} aria-hidden="true" />}
          </button>

          <span className="theme-toggle-wrap">
            <ThemeToggle />
          </span>

          {showLogoutAction ? (
            <div className="account-profile-control" ref={accountPopoverRef}>
              <button
                ref={accountTriggerRef}
                className="icon-button account-link"
                type="button"
                aria-label="Account actions"
                aria-haspopup={logoutConfirmationSource === 'profile' ? 'dialog' : 'menu'}
                aria-expanded={profileOpen}
                aria-controls="account-profile-menu"
                aria-current={location.pathname === '/account' ? 'page' : undefined}
                disabled={logoutBusy}
                onClick={() => {
                  setLogoutConfirmation(null);
                  setProfileLocationKey((current) => current === location.key ? null : location.key);
                }}
              >
                <UserRound size={19} aria-hidden="true" />
              </button>
              {profileOpen && (
                <div
                  className="account-profile-menu"
                  id="account-profile-menu"
                  role={logoutConfirmationSource === 'profile' ? 'dialog' : 'menu'}
                  aria-label={logoutConfirmationSource === 'profile' ? 'Confirm sign out' : 'Account actions'}
                  aria-labelledby={logoutConfirmationSource === 'profile' ? 'account-profile-logout-title' : undefined}
                >
                  <span role="presentation">{logoutBusy ? 'Signing out…' : user?.name || user?.email || 'Signed in'}</span>
                  {logoutConfirmationSource === 'profile' ? (
                    <div className="account-profile-logout-confirmation" role="group" aria-labelledby="account-profile-logout-title" aria-busy={logoutBusy}>
                      <div className="account-profile-logout-copy">
                        <strong id="account-profile-logout-title">Sign out?</strong>
                        <span>You'll need to sign in again to continue shopping.</span>
                      </div>
                      <div className="account-profile-logout-actions">
                        <button ref={logoutCancelRef} type="button" className="account-profile-logout-cancel" onClick={cancelLogoutConfirmation} disabled={logoutBusy}>
                          Stay signed in
                        </button>
                        <button type="button" className="account-profile-logout-confirm" onClick={() => void signOut()} disabled={logoutBusy} aria-label={logoutBusy ? 'Signing out' : 'Confirm sign out'}>
                          {logoutBusy ? <LoaderCircle className="account-logout-spinner" size={15} aria-hidden="true" /> : <LogOut size={15} aria-hidden="true" />}
                          <span>{logoutBusy ? 'Signing out…' : 'Sign out'}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      ref={profileLogoutRef}
                      type="button"
                      role="menuitem"
                      className="account-profile-logout"
                      onClick={(event) => requestLogoutConfirmation(event, 'profile')}
                      disabled={logoutBusy}
                      aria-label="Sign out of your Nishree account"
                    >
                      <LogOut size={16} aria-hidden="true" />
                      <span>Sign out</span>
                      <ArrowRight className="account-profile-logout-arrow" size={15} aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <Link
              to={accountTo}
              className="icon-button account-link"
              aria-label={user ? 'Your account' : 'Sign in'}
              aria-current={location.pathname === accountTo ? 'page' : undefined}
            >
              <UserRound size={19} aria-hidden="true" />
            </Link>
          )}

          <Link
            to="/wishlist"
            className="icon-button wishlist-link"
            aria-label="Your wishlist"
          >
            <Heart size={19} aria-hidden="true" />
          </Link>

          <Link
            to="/bag"
            className="bag-link"
            aria-label={`Bag ${itemCount}, view your shopping bag`}
            aria-current={location.pathname === '/bag' ? 'page' : undefined}
          >
            <ShoppingBag size={19} aria-hidden="true" />
            <span className="bag-label">Bag</span>
            <span className="bag-count" aria-label={`${itemCount} items`}>
              {itemCount}
            </span>
          </Link>
          {user && (
            <NotificationCenter
              scope="customer"
              unreadCount={notificationUnreadCount}
              onUnreadCountChange={setNotificationUnreadCount}
              countError={notificationCountError}
            />
          )}
        </div>
      </div>

      {searchOpen && (
        <form
          id="header-search"
          className="header-search"
          onSubmit={submitSearch}
          role="search"
        >
          <Search size={18} aria-hidden="true" />
          <label className="sr-only" htmlFor="site-search">
            Search the collection
          </label>
          <input
            ref={searchInputRef}
            id="site-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search the collection"
            autoComplete="off"
          />
          <button type="submit" aria-label="Submit search">
            <ArrowRight size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={closeSearch}
            aria-label="Close search"
          >
            <X size={17} aria-hidden="true" />
          </button>
        </form>
      )}

      <nav
        className={`mobile-navigation${menuOpen ? ' is-open' : ''}`}
        id="mobile-navigation"
        aria-label="Mobile navigation"
        aria-hidden={!menuOpen}
        inert={!menuOpen}
      >
        <NavLink
          ref={firstMobileLinkRef}
          to="/shop"
          tabIndex={menuOpen ? 0 : -1}
          onClick={closeMobileMenu}
        >
          Collection
          <ArrowRight size={16} aria-hidden="true" />
        </NavLink>
        <Link
          to="/new-arrivals"
          tabIndex={menuOpen ? 0 : -1}
          onClick={closeMobileMenu}
        >
          New arrivals
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
        <NavLink
          to="/about"
          tabIndex={menuOpen ? 0 : -1}
          onClick={closeMobileMenu}
        >
          Our story
          <ArrowRight size={16} aria-hidden="true" />
        </NavLink>
        <NavLink
          to="/blogs"
          tabIndex={menuOpen ? 0 : -1}
          onClick={closeMobileMenu}
        >
          Journal
          <ArrowRight size={16} aria-hidden="true" />
        </NavLink>
        <NavLink
          to="/contact"
          tabIndex={menuOpen ? 0 : -1}
          onClick={closeMobileMenu}
        >
          Contact
          <ArrowRight size={16} aria-hidden="true" />
        </NavLink>
        {showLogoutAction ? (
          logoutConfirmationSource === 'mobile' ? (
            <div className="mobile-navigation-logout-confirmation" id="mobile-logout-confirmation" role="group" aria-labelledby="mobile-logout-confirm-title" aria-busy={logoutBusy}>
              <div className="mobile-navigation-logout-copy">
                <strong id="mobile-logout-confirm-title">Sign out?</strong>
                <span>You'll need to sign in again to continue shopping.</span>
              </div>
              <div className="mobile-navigation-logout-actions">
                <button ref={logoutCancelRef} type="button" className="mobile-navigation-logout-cancel" tabIndex={menuOpen ? 0 : -1} onClick={cancelLogoutConfirmation} disabled={logoutBusy}>
                  Stay signed in
                </button>
                <button type="button" className="mobile-navigation-logout-confirm" tabIndex={menuOpen ? 0 : -1} onClick={() => void signOut()} disabled={logoutBusy} aria-label={logoutBusy ? 'Signing out' : 'Confirm sign out'}>
                  {logoutBusy ? <LoaderCircle className="account-logout-spinner" size={15} aria-hidden="true" /> : <LogOut size={15} aria-hidden="true" />}
                  <span>{logoutBusy ? 'Signing out…' : 'Sign out'}</span>
                </button>
              </div>
            </div>
          ) : (
            <button
              ref={mobileLogoutRef}
              type="button"
              className="mobile-navigation-action account-profile-logout"
              tabIndex={menuOpen ? 0 : -1}
              onClick={(event) => requestLogoutConfirmation(event, 'mobile')}
              disabled={logoutBusy}
              aria-label="Sign out of your Nishree account"
            >
              <span>Sign out</span>
              <LogOut size={16} aria-hidden="true" />
            </button>
          )
        ) : (
          <Link
            to={accountTo}
            tabIndex={menuOpen ? 0 : -1}
            onClick={closeMobileMenu}
            aria-current={location.pathname === accountTo ? 'page' : undefined}
          >
            {user ? 'Your account' : 'Sign in'}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        )}
        <Link
          to="/wishlist"
          tabIndex={menuOpen ? 0 : -1}
          onClick={closeMobileMenu}
        >
          Saved pieces
          <Heart size={16} aria-hidden="true" />
        </Link>
        <div className="mobile-theme-setting">
          <span>
            <strong>Appearance</strong>
            <small>Choose light or dark mode</small>
          </span>
          <ThemeToggle variant="mobile" />
        </div>
      </nav>
    </header>
  );
}
