const authPaths = new Set(['/login', '/register', '/forgot-password']);
const PURCHASED_STORAGE_KEY = 'nishree-welcome-offer-purchased';
const DEFAULT_FREQUENCY_DAYS = 7;

const getStorage = (storage, storageName = 'localStorage') => {
  if (storage) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window[storageName];
  } catch {
    return null;
  }
};

const readStoredState = (storageKey, storage, now) => {
  const browserStorage = getStorage(storage);
  if (!browserStorage) return null;
  try {
    const raw = browserStorage.getItem(storageKey);
    if (!raw) return null;
    if (raw === 'seen') {
      const migrated = { dismissedUntil: now + DEFAULT_FREQUENCY_DAYS * 24 * 60 * 60 * 1000 };
      browserStorage.setItem(storageKey, JSON.stringify(migrated));
      return migrated;
    }
    const value = JSON.parse(raw);
    return value && typeof value === 'object' ? value : null;
  } catch (error) {
    console.warn('Welcome offer display preference could not be read:', error.message);
    return null;
  }
};

export const getWelcomeOfferStorageKey = (revision) =>
  `nishree-welcome-offer-seen:${revision || 1}`;

export const getWelcomeOfferSessionKey = (revision) =>
  `nishree-welcome-offer-session:${revision || 1}`;

export const hasWelcomeOfferTriggered = (revision, storage) => {
  const browserStorage = getStorage(storage, 'sessionStorage');
  if (!browserStorage) return false;
  try {
    return browserStorage.getItem(getWelcomeOfferSessionKey(revision)) === 'shown';
  } catch {
    return false;
  }
};

export const rememberWelcomeOfferTriggered = (revision, storage) => {
  const browserStorage = getStorage(storage, 'sessionStorage');
  if (!browserStorage) return;
  try {
    browserStorage.setItem(getWelcomeOfferSessionKey(revision), 'shown');
  } catch (error) {
    console.warn('Welcome offer session state could not be saved:', error.message);
  }
};

export const getWelcomeOfferDelayStartedAt = (revision, storage, now = Date.now()) => {
  const browserStorage = getStorage(storage, 'sessionStorage');
  if (!browserStorage) return now;
  const key = `${getWelcomeOfferSessionKey(revision)}:delay-start`;
  try {
    const stored = Number(browserStorage.getItem(key));
    if (Number.isFinite(stored) && stored > 0) return stored;
    browserStorage.setItem(key, String(now));
  } catch (error) {
    console.warn('Welcome offer delay could not be persisted:', error.message);
  }
  return now;
};

export const recordWelcomeOfferPageView = (revision, pathname, storage) => {
  const browserStorage = getStorage(storage, 'sessionStorage');
  if (!browserStorage) return 1;
  const key = `${getWelcomeOfferSessionKey(revision)}:pages`;
  const currentPath = pathname || '/';
  try {
    const previous = JSON.parse(browserStorage.getItem(key) || 'null');
    if (previous?.lastPath === currentPath) return Math.max(1, Number(previous.count) || 1);
    const count = Math.max(0, Number(previous?.count) || 0) + 1;
    browserStorage.setItem(key, JSON.stringify({ count, lastPath: currentPath }));
    return count;
  } catch (error) {
    console.warn('Welcome offer page count could not be persisted:', error.message);
    return 1;
  }
};

export const getScrollDepthPercent = (scrollTop, maxScroll) => {
  if (!Number.isFinite(maxScroll) || maxScroll <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((scrollTop / maxScroll) * 10000) / 100));
};

export const isEligibleWelcomeOfferTrigger = (triggerType, offer, context = {}) => {
  if (triggerType === 'delay') return true;
  if (triggerType === 'scroll') {
    return Boolean(offer?.scrollTriggerEnabled)
      && context.scrollDepth >= Number(offer.scrollDepthPercent || 30);
  }
  if (triggerType === 'secondPage') {
    return Boolean(offer?.secondPageTriggerEnabled) && context.pageCount >= 2;
  }
  if (triggerType === 'exitIntent') return Boolean(offer?.exitIntentTriggerEnabled);
  return false;
};

export const isWelcomeOfferExitIntent = (event) =>
  event.clientY <= 0 && !event.relatedTarget;

export const hasSeenWelcomeOffer = (storageKey, storage, now = Date.now()) => {
  const state = readStoredState(storageKey, storage, now);
  return Boolean(state?.claimed || (Number(state?.dismissedUntil) > now));
};

export const hasClaimedWelcomeOffer = (storageKey, storage) => {
  return Boolean(readStoredState(storageKey, storage, Date.now())?.claimed);
};

export const rememberWelcomeOfferDismissal = (
  storageKey,
  frequencyDays = DEFAULT_FREQUENCY_DAYS,
  storage,
  now = Date.now(),
) => {
  const browserStorage = getStorage(storage);
  if (!browserStorage) return;
  try {
    browserStorage.setItem(storageKey, JSON.stringify({
      dismissedUntil: now + frequencyDays * 24 * 60 * 60 * 1000,
    }));
  } catch (error) {
    console.warn('Welcome offer dismissal could not be saved:', error.message);
  }
};

export const rememberWelcomeOfferClaimed = (storageKey, storage, now = Date.now()) => {
  const browserStorage = getStorage(storage);
  if (!browserStorage) return;
  try {
    browserStorage.setItem(storageKey, JSON.stringify({ claimed: true, claimedAt: now }));
  } catch (error) {
    console.warn('Welcome offer claim preference could not be saved:', error.message);
  }
};

export const hasWelcomeOfferPurchase = (storage) => {
  const browserStorage = getStorage(storage);
  if (!browserStorage) return false;
  try {
    return browserStorage.getItem(PURCHASED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
};

export const rememberWelcomeOfferPurchase = (storage) => {
  const browserStorage = getStorage(storage);
  if (!browserStorage) return;
  try {
    browserStorage.setItem(PURCHASED_STORAGE_KEY, 'true');
  } catch (error) {
    console.warn('Welcome offer purchase history could not be saved:', error.message);
  }
};

export const hasActiveAdminSession = (storage) => {
  const browserStorage = getStorage(storage);
  if (!browserStorage) return false;
  try {
    return Boolean(browserStorage.getItem('nishree-admin-last-activity'));
  } catch {
    return false;
  }
};

const isAdminUser = (user) => {
  const role = String(user?.role || user?.accountType || user?.userType || '').toLowerCase();
  return role === 'admin' || role === 'super_admin' || role === 'superadmin';
};

export const shouldShowWelcomeOffer = ({
  enabled,
  settingsLoaded,
  authLoading,
  user,
  pathname,
  adminSession = false,
  firstTimeBuyersOnly = true,
  claimed = false,
  storageKey,
  storage,
  now = Date.now(),
}) => {
  if (!enabled || !settingsLoaded || authLoading || user || isAdminUser(user) || adminSession) return false;
  if (authPaths.has(pathname) || pathname === '/bag') return false;
  if (/(^|\/)checkout(?:\/|$)/i.test(pathname || '/')) return false;
  if (pathname === '/admin' || pathname?.startsWith('/admin/')) return false;
  if (pathname === '/account' || pathname?.startsWith('/account/')) return false;
  if (claimed) return false;
  if (firstTimeBuyersOnly && hasWelcomeOfferPurchase(storage)) return false;
  if (storageKey && hasSeenWelcomeOffer(storageKey, storage, now)) return false;
  return true;
};
