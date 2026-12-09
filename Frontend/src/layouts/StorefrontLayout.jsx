import { Outlet, useLocation } from 'react-router-dom';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import SiteHeader from '../components/SiteHeader';
import SiteFooter from '../components/SiteFooter';
import BackToTop from '../components/BackToTop';
import CartDrawer from '../components/CartDrawer';
import BackNavigation from '../components/BackNavigation';
import { useAuth } from '../auth/useAuth';
import { useStoreSettings } from '../settings/useStoreSettings';
import { useTheme } from '../theme/ThemeContext';
import { dispatchCookieConsentChange } from '../utils/cookieConsent';
import CookieConsentBanner from '../components/CookieConsentBanner';
import WelcomeOfferModal from '../components/WelcomeOfferModal';
import {
  getScrollDepthPercent,
  getWelcomeOfferDelayStartedAt,
  getWelcomeOfferStorageKey,
  hasActiveAdminSession,
  hasWelcomeOfferTriggered,
  isEligibleWelcomeOfferTrigger,
  isWelcomeOfferExitIntent,
  recordWelcomeOfferPageView,
  rememberWelcomeOfferTriggered,
  shouldShowWelcomeOffer,
} from '../components/welcomeOfferState';
const SignatureReveal = lazy(() => import('../components/SignatureReveal'));

export default function StorefrontLayout() {
  const location = useLocation();
  const { user, loading: authLoading } = useAuth();
  const { theme } = useTheme();
  const { welcomeOfferModal, welcomeOfferClaimed, storeSettingsLoaded, storeSettingsError } = useStoreSettings();
  const [revealDone, setRevealDone] = useState(false);
  const [openedOfferRevision, setOpenedOfferRevision] = useState(null);
  const welcomeOfferTriggeredRevision = useRef(null);
  const [initialPath] = useState(() => typeof window !== 'undefined' ? window.location.pathname : '/');
  const initialHome = initialPath === '/' || initialPath === '/home';
  const isHomePage = location.pathname === '/' || location.pathname === '/home';
  const isAuthPage = ['/login', '/register', '/forgot-password'].includes(location.pathname);
  const isJournalRoute = location.pathname === '/blogs' || location.pathname.startsWith('/blogs/');
  const isWishlistPage = location.pathname === '/account/wishlist';
  const isShoppingBagPage = location.pathname === '/bag';
  const isAccountDashboard = location.pathname.replace(/\/+$/, '') === '/account';
  const isAccountArea = location.pathname === '/account' || location.pathname.startsWith('/account/');
  const welcomeOfferStorageKey = getWelcomeOfferStorageKey(welcomeOfferModal?.revision);
  const welcomeOfferRevision = welcomeOfferModal?.revision || 1;
  const welcomeOfferEligible = shouldShowWelcomeOffer({
    enabled: welcomeOfferModal?.enabled && !storeSettingsError,
    settingsLoaded: storeSettingsLoaded,
    authLoading,
    user,
    pathname: location.pathname,
    adminSession: hasActiveAdminSession(),
    firstTimeBuyersOnly: welcomeOfferModal?.firstTimeBuyersOnly,
    claimed: welcomeOfferClaimed,
    storageKey: welcomeOfferStorageKey,
  });
  const welcomeOfferOpen = welcomeOfferEligible && openedOfferRevision === welcomeOfferRevision;

  useEffect(() => {
    const closeOnCustomerSessionChange = () => setOpenedOfferRevision(null);
    window.addEventListener('nishree:customer-session-changed', closeOnCustomerSessionChange);
    return () => window.removeEventListener('nishree:customer-session-changed', closeOnCustomerSessionChange);
  }, []);

  useEffect(() => {
    if (!welcomeOfferEligible) return undefined;

    const revision = welcomeOfferRevision;
    if (welcomeOfferTriggeredRevision.current === revision || hasWelcomeOfferTriggered(revision)) return undefined;
    let active = true;
    const trigger = () => {
      if (!active || welcomeOfferTriggeredRevision.current === revision || hasWelcomeOfferTriggered(revision)) return;
      welcomeOfferTriggeredRevision.current = revision;
      rememberWelcomeOfferTriggered(revision);
      setOpenedOfferRevision(revision);
    };

    const pageCount = recordWelcomeOfferPageView(revision, location.pathname);
    const delayStartedAt = getWelcomeOfferDelayStartedAt(revision);
    const delayMs = Math.max(0, (welcomeOfferModal?.openAfterMs ?? 5000) - (Date.now() - delayStartedAt));
    const delayTimer = window.setTimeout(trigger, delayMs);

    const handleScroll = () => {
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      const scrollDepth = getScrollDepthPercent(window.scrollY, maxScroll);
      if (isEligibleWelcomeOfferTrigger('scroll', welcomeOfferModal, { scrollDepth })) trigger();
    };
    const handleExitIntent = (event) => {
      if (isWelcomeOfferExitIntent(event)
        && isEligibleWelcomeOfferTrigger('exitIntent', welcomeOfferModal)) {
        trigger();
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    document.addEventListener('mouseout', handleExitIntent);
    handleScroll();

    if (isEligibleWelcomeOfferTrigger('secondPage', welcomeOfferModal, { pageCount })) trigger();

    return () => {
      active = false;
      window.clearTimeout(delayTimer);
      window.removeEventListener('scroll', handleScroll);
      document.removeEventListener('mouseout', handleExitIntent);
    };
  }, [
    location.pathname,
    welcomeOfferEligible,
    welcomeOfferModal,
    welcomeOfferRevision,
  ]);

  useEffect(() => {
    if (location.hash) {
      const frame = window.requestAnimationFrame(() => document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView({ behavior: 'smooth' }));
      return () => window.cancelAnimationFrame(frame);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
    return undefined;
  }, [location.pathname, location.hash]);

  return <>
    <a className="skip-link" href="#main-content">Skip to content</a>
    <SiteHeader />
    <main id="main-content" className={`storefront-main${isHomePage ? ' has-home-hero' : ''}${isWishlistPage ? ' has-wishlist-page' : ''}${isShoppingBagPage ? ' has-shopping-bag' : ''}${isAccountDashboard ? ' is-account-dashboard' : ''}${isAccountArea ? ' is-account-area' : ''}`}>
      {!isAuthPage && !isJournalRoute && !isAccountArea && <BackNavigation />}
      <Outlet />
    </main>
    {isHomePage && <BackToTop />}
    <SiteFooter />
    <CartDrawer />
    <CookieConsentBanner
      theme={theme}
      policyHref="/policies/privacy"
      policyLabel="Privacy policy"
      onConsentChange={dispatchCookieConsentChange}
    />
    {welcomeOfferOpen && welcomeOfferEligible && <WelcomeOfferModal key={welcomeOfferModal.revision} offer={welcomeOfferModal} />}
    {initialHome && !revealDone && <Suspense fallback={null}><SignatureReveal onComplete={() => setRevealDone(true)} /></Suspense>}
  </>;
}
