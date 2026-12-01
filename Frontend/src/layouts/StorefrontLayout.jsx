import { Outlet, useLocation } from 'react-router-dom';
import { lazy, Suspense, useEffect, useState } from 'react';
import SiteHeader from '../components/SiteHeader';
import SiteFooter from '../components/SiteFooter';
import CartDrawer from '../components/CartDrawer';
import BackNavigation from '../components/BackNavigation';
const SignatureReveal = lazy(() => import('../components/SignatureReveal'));

export default function StorefrontLayout() {
  const location = useLocation();
  const [revealDone, setRevealDone] = useState(false);
  const [initialPath] = useState(() => typeof window !== 'undefined' ? window.location.pathname : '/');
  const initialHome = initialPath === '/' || initialPath === '/home';
  const isHomePage = location.pathname === '/' || location.pathname === '/home';
  const isAuthPage = ['/login', '/register', '/forgot-password'].includes(location.pathname);
  const isJournalRoute = location.pathname === '/blogs' || location.pathname.startsWith('/blogs/');
  const isWishlistPage = location.pathname === '/account/wishlist';
  const isShoppingBagPage = location.pathname === '/bag';
  const isAccountDashboard = location.pathname.replace(/\/+$/, '') === '/account';
  const isAccountArea = location.pathname === '/account' || location.pathname.startsWith('/account/');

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
    <SiteFooter />
    <CartDrawer />
    {initialHome && !revealDone && <Suspense fallback={null}><SignatureReveal onComplete={() => setRevealDone(true)} /></Suspense>}
  </>;
}
