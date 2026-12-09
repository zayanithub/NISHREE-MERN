import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Boxes, ChevronDown, ChevronLeft, ChevronRight, ClipboardList, Headphones, Images, LayoutDashboard, LogOut, Menu, Package, RefreshCcw, ScrollText, Search, Settings2, Tags, TicketPercent, Truck, UsersRound, X, BookOpenText, ReceiptText, Clock3, Gift } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { useAdminAuth } from './useAdminAuth';
import { PrintableBrandFooter, PrintableBrandHeader } from '../components/PrintableBranding';
import { useStoreSettings } from '../settings/useStoreSettings';
import '../components/PrintableDocuments.css';
import companyLogo from '../assets/Nishree Attaire Company Logo HD_640x640.webp';
import { ThemeToggle } from '../theme/ThemeContext';
import BackNavigation from '../components/BackNavigation';
import NotificationCenter from '../components/NotificationCenter';
import { normalizeApiError } from '../api/client';
import { adminApi } from './adminApi';
import './AdminWorkspace.css';
import './AdminPremium.css';
import './AdminDesignSystem.css';
import './AdminRedesign.css';
import './AdminShell.css';

const navigationGroups = [
  { label: 'Overview', items: [{ to: '/admin', label: 'Overview', Icon: LayoutDashboard, end: true }] },
  { label: 'Catalog & inventory', items: [
    { to: '/admin/products', label: 'Products', Icon: Package },
    { to: '/admin/categories', label: 'Categories', Icon: Tags },
    { to: '/admin/inventory', label: 'Inventory', Icon: Boxes },
  ] },
  { label: 'Orders & fulfillment', items: [
    { to: '/admin/orders', label: 'Orders', Icon: ClipboardList },
    { to: '/admin/shipping', label: 'Shipping', Icon: Truck },
    { to: '/admin/billing/labels', label: 'Shipping labels', Icon: Truck },
    { to: '/admin/aftercare', label: 'Returns & refunds', Icon: RefreshCcw },
  ] },
  { label: 'Customers', items: [
    { to: '/admin/customers', label: 'Customers', Icon: UsersRound },
    { to: '/admin/support', label: 'Customer support', Icon: Headphones },
  ] },
  { label: 'Storefront & policies', items: [
    { to: '/admin/homepage-images', label: 'Homepage images', Icon: Images },
    { to: '/admin/countdown-banner', label: 'Sale banner', Icon: Clock3 },
    { to: '/admin/welcome-offer', label: 'Welcome offer', Icon: Gift },
    { to: '/admin/blogs', label: 'Journal', Icon: BookOpenText },
    { to: '/admin/coupons', label: 'Coupons', Icon: TicketPercent },
    { to: '/admin/policies', label: 'Store policies', Icon: ScrollText },
  ] },
  { label: 'Billing & tax', items: [
    { to: '/admin/billing/quick-bill', label: 'Quick billing', Icon: ReceiptText },
    { to: '/admin/billing/invoices', label: 'Tax invoices', Icon: ScrollText },
    { to: '/admin/billing/reports', label: 'GST reports', Icon: LayoutDashboard },
    { to: '/admin/billing/credit-notes', label: 'Credit notes', Icon: RefreshCcw },
    { to: '/admin/billing/transactions', label: 'Transactions', Icon: ClipboardList },
  ] },
  { label: 'Settings', items: [
    { to: '/admin/settings', label: 'Store details', Icon: Settings2 },
    { to: '/admin/billing/settings', label: 'Tax settings', Icon: Settings2 },
  ] },
];
const navigation = navigationGroups.flatMap(({ items }) => items);

export default function AdminLayout() {
  const { admin, logout } = useAdminAuth();
  const storeSettings = useStoreSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const reduceMotion = useReducedMotion();
  const navigationToggleRef = useRef(null);
  const navigationCloseRef = useRef(null);
  const profileMenuRef = useRef(null);
  const profileTriggerRef = useRef(null);
  const [navigationOpenFor, setNavigationOpenFor] = useState(null);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [observedLocationKey, setObservedLocationKey] = useState(location.key);
  const [isMobileViewport, setIsMobileViewport] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches
  ));
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia('(min-width: 768px) and (max-width: 1023px)').matches
  ));
  const [overviewSearch, setOverviewSearch] = useState('');
  const [notificationUnreadCount, setNotificationUnreadCount] = useState(0);
  const [notificationCountError, setNotificationCountError] = useState('');
  if (observedLocationKey !== location.key) {
    setObservedLocationKey(location.key);
    setNavigationOpenFor(null);
  }
  const navigationOpen = navigationOpenFor === location.key;
  const isOverview = location.pathname === '/admin';
  const matchingPages = useMemo(() => {
    const query = overviewSearch.trim().toLowerCase();
    return query ? navigation.filter(({ label }) => label.toLowerCase().includes(query)).slice(0, 5) : [];
  }, [overviewSearch]);
  const currentPage = navigation.find(({ to, end }) => end
    ? location.pathname === to
    : location.pathname === to || location.pathname.startsWith(`${to}/`)) || navigation[0];

  useEffect(() => {
    const mobileQuery = window.matchMedia('(max-width: 767px)');
    const tabletQuery = window.matchMedia('(min-width: 768px) and (max-width: 1023px)');
    const syncViewport = () => {
      setIsMobileViewport(mobileQuery.matches);
      setSidebarCollapsed(tabletQuery.matches);
      if (!mobileQuery.matches) setNavigationOpenFor(null);
      if (mobileQuery.matches) setProfileMenuOpen(false);
    };
    mobileQuery.addEventListener('change', syncViewport);
    tabletQuery.addEventListener('change', syncViewport);
    return () => {
      mobileQuery.removeEventListener('change', syncViewport);
      tabletQuery.removeEventListener('change', syncViewport);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const refreshNotificationCount = async () => {
      try {
        const count = await adminApi.unreadNotificationCount();
        if (active) {
          setNotificationUnreadCount(Number(count) || 0);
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
    window.addEventListener('nishree:admin-notifications-updated', onNotificationsUpdated);
    void refreshNotificationCount();
    return () => {
      active = false;
      window.removeEventListener('nishree:admin-notifications-updated', onNotificationsUpdated);
    };
  }, []);

  useEffect(() => {
    if (!navigationOpen) return undefined;
    const compactNavigation = isMobileViewport;
    const previousOverflow = document.body.style.overflow;
    const navigationToggle = navigationToggleRef.current;
    if (compactNavigation) {
      document.body.style.overflow = 'hidden';
      navigationCloseRef.current?.focus();
    }
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setNavigationOpenFor(null);
        return;
      }
      if (event.key !== 'Tab' || !compactNavigation) return;
      const focusable = [...document.querySelectorAll('#admin-navigation a[href], #admin-navigation button:not([disabled])')]
        .filter((element) => element.getClientRects().length > 0);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (compactNavigation) navigationToggle?.focus();
    };
  }, [isMobileViewport, navigationOpen]);

  useEffect(() => {
    if (!profileMenuOpen) return undefined;
    const onPointerDown = (event) => {
      if (!profileMenuRef.current?.contains(event.target)) setProfileMenuOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      setProfileMenuOpen(false);
      profileTriggerRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [profileMenuOpen]);

  const signOut = async () => {
    setProfileMenuOpen(false);
    await logout();
    navigate('/admin/login', { replace: true });
  };
  const toggleSidebar = () => setSidebarCollapsed((collapsed) => !collapsed);
  const toggleNavigation = () => {
    setNavigationOpenFor((openFor) => (openFor === location.key ? null : location.key));
  };
  const closeNavigation = () => setNavigationOpenFor(null);
  const searchPages = (event) => {
    event.preventDefault();
    if (!matchingPages.length) return;
    navigate(matchingPages[0].to);
    setOverviewSearch('');
  };
  return <div className={`admin-shell${sidebarCollapsed ? ' is-sidebar-collapsed' : ''}${isOverview ? ' is-overview' : ''}`}>
    <div className="admin-generic-print-brand print-only-branding"><PrintableBrandHeader storeName={storeSettings.storeName} address={storeSettings.businessAddress} supportEmail={storeSettings.supportEmail} supportPhone={storeSettings.supportPhone} /></div>
    <button className={`admin-nav-scrim${navigationOpen ? ' is-visible' : ''}`} type="button" aria-label="Close admin navigation" aria-hidden={!navigationOpen} tabIndex={navigationOpen ? 0 : -1} onClick={closeNavigation} />
    <aside id="admin-navigation" className={`admin-sidebar${navigationOpen ? ' is-open' : ''}`} aria-label="Admin navigation" aria-hidden={!navigationOpen && isMobileViewport} inert={!navigationOpen && isMobileViewport}>
      <div className="admin-brand">
        <span className="admin-brand-mark"><img src={companyLogo} alt="Nishree Attire" width="44" height="44" /><span className="admin-brand-badge">ADMIN</span></span>
        <div className="admin-brand-copy"><strong>Nishree</strong><small>ATTIRE · ADMIN STUDIO</small></div>
        <button className="admin-sidebar-collapse" type="button" onClick={toggleSidebar} aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!sidebarCollapsed} aria-controls="admin-navigation" title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
          {sidebarCollapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
        </button>
        <button ref={navigationCloseRef} className="admin-nav-close" type="button" aria-label="Close admin navigation" onClick={closeNavigation} tabIndex={navigationOpen ? 0 : -1}><X size={19} /></button>
      </div>
      <div className="admin-sidebar-kicker"><span className="admin-sidebar-live-dot" />YOUR ATELIER, IN ONE PLACE</div>
      <nav aria-label="Primary">
        {navigationGroups.map(({ label: groupLabel, items }) => <div className="admin-nav-group" key={groupLabel}>
          <span className="admin-nav-group-label">{groupLabel}</span>
          {items.map(({ to, label, Icon, end }) => <NavLink key={to} to={to} end={end} title={sidebarCollapsed ? label : undefined} aria-label={sidebarCollapsed ? label : undefined} onClick={closeNavigation}>
            <Icon size={18} strokeWidth={1.7} aria-hidden="true" /><span>{label}</span><ChevronRight className="admin-nav-item-arrow" size={14} aria-hidden="true" />
          </NavLink>)}
        </div>)}
      </nav>
      <div className="admin-sidebar-bottom">
        <div className="admin-user-chip" title={sidebarCollapsed ? `${admin?.name || 'Administrator'} · ${admin?.role?.name || 'Store administrator'}` : undefined}>
          <span className="admin-user-avatar" aria-hidden="true">{admin?.name?.slice(0, 1) || 'N'}</span>
          <div><strong>{admin?.name || 'Administrator'}</strong><small>{admin?.role?.name || 'Store administrator'}</small></div>
        </div>
        <button type="button" onClick={signOut} aria-label="Sign out" title={sidebarCollapsed ? 'Sign out' : undefined}><LogOut size={17} aria-hidden="true" /><span>Sign out</span></button>
        <a href="/" className="admin-store-link" aria-label="View storefront" title={sidebarCollapsed ? 'View storefront' : undefined}><span>View storefront</span><span aria-hidden="true">↗</span></a>
      </div>
    </aside>
    <main className="admin-main">
      <header className="admin-topbar">
        <button ref={navigationToggleRef} className="admin-nav-toggle" type="button" aria-label={navigationOpen ? 'Close admin navigation' : 'Open admin navigation'} aria-expanded={navigationOpen} aria-controls="admin-navigation" onClick={toggleNavigation}>
          {navigationOpen ? <X size={19} /> : <Menu size={19} />}
        </button>
        <div className="admin-topbar-title"><span className="eyebrow">NISHREE ATTIRE · ADMIN STUDIO</span><strong>{currentPage.label}</strong></div>
        {isOverview && <div className="admin-overview-search-wrap">
          <form className="admin-overview-search" role="search" onSubmit={searchPages}><Search size={16} aria-hidden="true" /><input value={overviewSearch} onChange={(event) => setOverviewSearch(event.target.value)} placeholder="Find an admin page…" aria-label="Find an admin page" autoComplete="off" /><kbd>↵</kbd></form>
          {matchingPages.length > 0 && <div className="admin-overview-search-results" role="listbox" aria-label="Matching admin pages">{matchingPages.map(({ to, label, Icon }) => <button key={to} type="button" role="option" aria-selected="false" onClick={() => { navigate(to); setOverviewSearch(''); }}><Icon size={15} aria-hidden="true" /><span>{label}</span></button>)}</div>}
        </div>}
        <div className="admin-topbar-actions">
          <ThemeToggle />
          <div className="admin-profile-menu" ref={profileMenuRef}>
            <button
              ref={profileTriggerRef}
              className="admin-profile-trigger"
              type="button"
              aria-label={`Open profile menu for ${admin?.name || 'Administrator'}`}
              aria-haspopup="menu"
              aria-expanded={profileMenuOpen}
              aria-controls="admin-profile-menu"
              onClick={() => setProfileMenuOpen((open) => !open)}
            >
              <span className="admin-profile-avatar" aria-hidden="true">{admin?.name?.trim()?.[0]?.toUpperCase() || 'N'}</span>
              <span className="admin-profile-copy"><strong>{admin?.name || 'Administrator'}</strong><small>{admin?.role?.name || 'Store administrator'}</small></span>
              <ChevronDown size={15} aria-hidden="true" />
            </button>
            {profileMenuOpen && <div
              id="admin-profile-menu"
              className="admin-profile-popover"
              role="menu"
              aria-label="Admin profile"
              onKeyDown={(event) => {
                if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
                const items = [...event.currentTarget.querySelectorAll('[role="menuitem"]')];
                const currentIndex = items.indexOf(document.activeElement);
                const step = event.key === 'ArrowDown' ? 1 : -1;
                const nextIndex = (currentIndex + step + items.length) % items.length;
                event.preventDefault();
                items[nextIndex]?.focus();
              }}
            >
              <div className="admin-profile-popover-heading">
                <strong>{admin?.name || 'Administrator'}</strong>
                <span>{admin?.email || 'Admin email unavailable'}</span>
              </div>
              <NavLink role="menuitem" to="/admin/settings" onClick={() => setProfileMenuOpen(false)}>
                <Settings2 size={15} aria-hidden="true" /> Manage store details
              </NavLink>
              <button role="menuitem" type="button" onClick={signOut}>
                <LogOut size={15} aria-hidden="true" /> Sign out
              </button>
            </div>}
          </div>
          <NotificationCenter
            scope="admin"
            unreadCount={notificationUnreadCount}
            onUnreadCountChange={setNotificationUnreadCount}
            countError={notificationCountError}
          />
        </div>
      </header>
      <div className="admin-content">
        <BackNavigation />
        <motion.div key={location.pathname} className="admin-route-transition" initial={reduceMotion ? false : { opacity: 0, y: 9 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .32, ease: [0.22, 1, 0.36, 1] }}><Outlet /></motion.div>
      </div>
    </main>
    <div className="admin-generic-print-footer print-only-branding"><PrintableBrandFooter storeName={storeSettings.storeName} supportEmail={storeSettings.supportEmail} supportPhone={storeSettings.supportPhone} note="Nishree Attire · Printed copy" /></div>
  </div>;
}
