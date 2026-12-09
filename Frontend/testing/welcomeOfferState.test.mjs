import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getScrollDepthPercent,
  getWelcomeOfferDelayStartedAt,
  getWelcomeOfferStorageKey,
  hasClaimedWelcomeOffer,
  hasSeenWelcomeOffer,
  hasWelcomeOfferPurchase,
  hasWelcomeOfferTriggered,
  isEligibleWelcomeOfferTrigger,
  isWelcomeOfferExitIntent,
  recordWelcomeOfferPageView,
  rememberWelcomeOfferClaimed,
  rememberWelcomeOfferDismissal,
  rememberWelcomeOfferPurchase,
  rememberWelcomeOfferTriggered,
  shouldShowWelcomeOffer,
} from '../src/components/welcomeOfferState.js';

const baseState = {
  enabled: true,
  settingsLoaded: true,
  authLoading: false,
  user: null,
  pathname: '/',
};

const memoryStorage = () => {
  const items = new Map();
  return {
    getItem: (key) => items.get(key) || null,
    setItem: (key, value) => items.set(key, value),
  };
};

test('waits for settings and authentication and excludes customers and admins', () => {
  assert.equal(shouldShowWelcomeOffer({ ...baseState, settingsLoaded: false }), false);
  assert.equal(shouldShowWelcomeOffer({ ...baseState, authLoading: true }), false);
  assert.equal(shouldShowWelcomeOffer({ ...baseState, user: { id: 'customer' } }), false);
  assert.equal(shouldShowWelcomeOffer({ ...baseState, user: { role: 'admin' } }), false);
  assert.equal(shouldShowWelcomeOffer({ ...baseState, adminSession: true }), false);
  assert.equal(shouldShowWelcomeOffer({ ...baseState, claimed: true }), false);
  assert.equal(shouldShowWelcomeOffer(baseState), true);
});

test('excludes checkout, account, auth, bag, and admin routes', () => {
  for (const pathname of [
    '/account',
    '/account/orders',
    '/checkout',
    '/checkout/payment',
    '/payment/checkout/return',
    '/bag',
    '/login',
    '/register',
    '/forgot-password',
    '/admin',
    '/admin/welcome-offer',
  ]) {
    assert.equal(shouldShowWelcomeOffer({ ...baseState, pathname }), false, pathname);
  }
});

test('first-time buyer rule excludes previous purchasers but can be disabled', () => {
  const storage = memoryStorage();
  assert.equal(hasWelcomeOfferPurchase(storage), false);
  rememberWelcomeOfferPurchase(storage);
  assert.equal(hasWelcomeOfferPurchase(storage), true);
  assert.equal(shouldShowWelcomeOffer({ ...baseState, firstTimeBuyersOnly: true, storage }), false);
  assert.equal(shouldShowWelcomeOffer({ ...baseState, firstTimeBuyersOnly: false, storage }), true);
});

test('delay, scroll, second-page, and exit-intent triggers obey settings', () => {
  const offer = {
    scrollTriggerEnabled: true,
    scrollDepthPercent: 30,
    secondPageTriggerEnabled: true,
    exitIntentTriggerEnabled: true,
  };
  assert.equal(isEligibleWelcomeOfferTrigger('delay', offer), true);
  assert.equal(getScrollDepthPercent(29, 100), 29);
  assert.equal(isEligibleWelcomeOfferTrigger('scroll', offer, { scrollDepth: 29.9 }), false);
  assert.equal(isEligibleWelcomeOfferTrigger('scroll', offer, { scrollDepth: 30 }), true);
  assert.equal(isEligibleWelcomeOfferTrigger('secondPage', offer, { pageCount: 1 }), false);
  assert.equal(isEligibleWelcomeOfferTrigger('secondPage', offer, { pageCount: 2 }), true);
  assert.equal(isEligibleWelcomeOfferTrigger('exitIntent', offer), true);
  assert.equal(isWelcomeOfferExitIntent({ clientY: 0, relatedTarget: null }), true);
  assert.equal(isWelcomeOfferExitIntent({ clientY: 3, relatedTarget: null }), false);
  assert.equal(isWelcomeOfferExitIntent({ clientY: 0, relatedTarget: {} }), false);
  assert.equal(isEligibleWelcomeOfferTrigger('scroll', { ...offer, scrollTriggerEnabled: false }, { scrollDepth: 100 }), false);
});

test('page counting ignores refreshes and delay timing persists for the tab session', () => {
  const storage = memoryStorage();
  assert.equal(recordWelcomeOfferPageView(5, '/', storage), 1);
  assert.equal(recordWelcomeOfferPageView(5, '/', storage), 1);
  assert.equal(recordWelcomeOfferPageView(5, '/shop', storage), 2);
  assert.equal(recordWelcomeOfferPageView(5, '/shop', storage), 2);
  assert.equal(recordWelcomeOfferPageView(5, '/blogs', storage), 3);
  assert.equal(getWelcomeOfferDelayStartedAt(5, storage, 1000), 1000);
  assert.equal(getWelcomeOfferDelayStartedAt(5, storage, 9000), 1000);
});

test('first eligible trigger is persisted once per session', () => {
  const storage = memoryStorage();
  assert.equal(hasWelcomeOfferTriggered(5, storage), false);
  rememberWelcomeOfferTriggered(5, storage);
  assert.equal(hasWelcomeOfferTriggered(5, storage), true);
});

test('dismissal uses the configured suppression window and expires', () => {
  const storage = memoryStorage();
  const key = getWelcomeOfferStorageKey(7);
  const now = 1_000_000;
  assert.equal(hasSeenWelcomeOffer(key, storage, now), false);
  rememberWelcomeOfferDismissal(key, 7, storage, now);
  assert.equal(hasSeenWelcomeOffer(key, storage, now + 6 * 24 * 60 * 60 * 1000), true);
  assert.equal(shouldShowWelcomeOffer({ ...baseState, storageKey: key, storage, now: now + 6 * 24 * 60 * 60 * 1000 }), false);
  assert.equal(hasSeenWelcomeOffer(key, storage, now + 7 * 24 * 60 * 60 * 1000 + 1), false);
  assert.equal(shouldShowWelcomeOffer({ ...baseState, storageKey: key, storage, now: now + 7 * 24 * 60 * 60 * 1000 + 1 }), true);
  assert.equal(hasSeenWelcomeOffer(getWelcomeOfferStorageKey(8), storage, now), false);
});

test('claims remain suppressed permanently for that campaign revision', () => {
  const storage = memoryStorage();
  const key = getWelcomeOfferStorageKey(9);
  rememberWelcomeOfferClaimed(key, storage, 1000);
  assert.equal(hasClaimedWelcomeOffer(key, storage), true);
  assert.equal(hasSeenWelcomeOffer(key, storage, 10_000_000_000), true);
  assert.equal(shouldShowWelcomeOffer({ ...baseState, storageKey: key, storage }), false);
  assert.equal(hasClaimedWelcomeOffer(getWelcomeOfferStorageKey(10), storage), false);
});

test('legacy dismissal state migrates to the seven-day suppression window', () => {
  const storage = memoryStorage();
  const key = getWelcomeOfferStorageKey(11);
  storage.setItem(key, 'seen');
  const now = 2_000_000;
  assert.equal(hasSeenWelcomeOffer(key, storage, now), true);
  assert.equal(hasSeenWelcomeOffer(key, storage, now + 6 * 24 * 60 * 60 * 1000), true);
});
