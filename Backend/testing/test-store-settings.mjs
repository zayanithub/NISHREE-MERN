import test from 'node:test';
import assert from 'node:assert/strict';
import Coupon from '../models/Coupon.js';
import StoreSettings from '../models/StoreSettings.js';
import { getPublicStoreSettingsController } from '../controllers/storeSettingsController.js';
import { getPublicStoreDetails, resolveWelcomeOfferPerk, updateStoreDetails } from '../service/storeSettingsService.js';
import { updateStoreSettingsSchema } from '../validations/storeSettingsValidation.js';

test('public store settings use official defaults when no settings record exists', async (t) => {
  t.mock.method(StoreSettings, 'findOne', () => ({ lean: async () => null }));
  const settings = await getPublicStoreDetails();

  assert.equal(settings.storeName, 'Nishree Attire');
  assert.equal(settings.supportEmail, 'info.nishree@gmail.com');
  assert.equal(settings.supportPhone, '9344901028');
  assert.equal(settings.businessAddress, '44/41, Pillaiyar Kovil 1st Street, Mambakkam, Chennai, Tamil Nadu 600127, India.');
  assert.equal(settings.whatsappUrl, 'https://wa.me/919344901028/?text=Hi,%20Can%20you%20send%20details%20about%20your%20products');
  assert.equal(settings.instagramUrl, 'https://www.instagram.com/nishree_fashions/');
  assert.equal(settings.facebookUrl, 'https://www.facebook.com/share/19KgfTEgdN/');
  assert.equal(settings.codLimit, 2000);
  assert.deepEqual(settings.countdownSaleBanner, {
    enabled: false,
    title: '',
    message: '',
    endsAt: '',
    endedMessage: 'This offer has ended.',
    code: '',
    actionLabel: '',
    actionHref: '',
  });
  assert.deepEqual(Object.keys(settings.policies), ['terms', 'privacy', 'returns', 'shipping']);
  assert.equal(settings.policies.terms.isPublished, true);
  assert.equal(settings.policies.privacy.isPublished, true);
  assert.match(settings.policies.returns.content, /within 7 days of receiving the product/i);
  assert.match(settings.policies.shipping.content, /5–10 business days after dispatch/i);
});

test('public settings expose welcome claim state only for the matching campaign cookie', async (t) => {
  t.mock.method(StoreSettings, 'findOne', () => ({
    lean: async () => ({ welcomeOfferModal: { revision: 12, enabled: false } }),
  }));
  let responseBody;
  const response = {
    status() { return this; },
    json(value) { responseBody = value; return this; },
  };

  await getPublicStoreSettingsController({
    cookies: { 'nishree-welcome-offer-claim': '12' },
  }, response, (error) => { throw error; });
  assert.equal(responseBody.visitorState.welcomeOfferClaimed, true);

  await getPublicStoreSettingsController({
    cookies: { 'nishree-welcome-offer-claim': '11' },
  }, response, (error) => { throw error; });
  assert.equal(responseBody.visitorState.welcomeOfferClaimed, false);
});

test('public store settings overlay configured values while keeping business rules fixed', async (t) => {
  t.mock.method(StoreSettings, 'findOne', () => ({
    lean: async () => ({ storeName: 'Nishree Attire', supportPhone: '9444000000', codLimit: 9000 }),
  }));
  const settings = await getPublicStoreDetails();

  assert.equal(settings.supportPhone, '9444000000');
  assert.equal(settings.supportEmail, 'info.nishree@gmail.com');
  assert.equal(settings.codLimit, 2000);
  assert.equal(settings.policies.terms.isPublished, true);
  assert.equal(settings.policies.returns.isPublished, true);
});

test('public policies upgrade built-in drafts and preserve customized content', async (t) => {
  t.mock.method(StoreSettings, 'findOne', () => ({
    lean: async () => ({
      policies: {
        terms: { content: '', isPublished: false },
        privacy: { content: '', isPublished: false },
        returns: {
          content: 'A return or exchange may be requested within 5 days of the purchase date. Every request is reviewed and must be approved before it is processed. For a damaged or defective item, please send photographs of the issue to us on WhatsApp so the team can review them.',
          isPublished: true,
        },
        shipping: {
          content: 'The public catalogue does not publish a delivery-time estimate or a shipping-fee schedule. The shipping charge recorded for an order is shown in its checkout summary. Please contact the store before placing an order if you need the dispatch or delivery details confirmed.',
          isPublished: true,
        },
      },
    }),
  }));
  const settings = await getPublicStoreDetails();

  assert.equal(settings.policies.terms.isPublished, true);
  assert.equal(settings.policies.privacy.isPublished, true);
  assert.match(settings.policies.returns.content, /within 7 days of receiving the product/i);
  assert.match(settings.policies.shipping.content, /5–10 business days after dispatch/i);
});

test('public store settings keep explicitly customized policy content', async (t) => {
  t.mock.method(StoreSettings, 'findOne', () => ({
    lean: async () => ({
      policies: { terms: { content: 'Custom terms.', isPublished: true } },
    }),
  }));
  const settings = await getPublicStoreDetails();

  assert.equal(settings.policies.terms.content, 'Custom terms.');
});

test('public store settings expose the saved countdown banner', async (t) => {
  t.mock.method(StoreSettings, 'findOne', () => ({
    lean: async () => ({
      countdownSaleBanner: {
        enabled: true,
        title: 'Festive edit',
        message: 'A little something for your next drape.',
        endsAt: '2026-12-31T23:59:59.000Z',
        endedMessage: 'This edit has ended.',
        code: 'FESTIVE',
        actionLabel: 'Shop the edit',
        actionHref: '/shop',
      },
    }),
  }));
  const settings = await getPublicStoreDetails();

  assert.equal(settings.countdownSaleBanner.enabled, true);
  assert.equal(settings.countdownSaleBanner.code, 'FESTIVE');
  assert.equal(settings.countdownSaleBanner.actionHref, '/shop');
});

test('public welcome offer details omit coupon codes until the offer is claimed', async (t) => {
  const couponId = '65c2a164b71e234a652e0b10';
  t.mock.method(StoreSettings, 'findOne', () => ({
    lean: async () => ({
      welcomeOfferModal: {
        enabled: true,
        openAfterMs: 8000,
        scrollTriggerEnabled: true,
        scrollDepthPercent: 30,
        secondPageTriggerEnabled: true,
        exitIntentTriggerEnabled: true,
        frequencyDays: 7,
        firstTimeBuyersOnly: true,
        title: 'A little welcome, from us',
        description: 'Choose a first-order offer.',
        image: '/homepage-images/hero-traditional-portrait.webp',
        perks: [{ couponId, title: 'A first-order saving', detail: 'Use it at checkout.' }],
        revision: 3,
      },
    }),
  }));
  t.mock.method(Coupon, 'find', () => ({
    select: () => ({ lean: async () => [{ _id: couponId, code: 'NISHREE15' }] }),
  }));

  const settings = await getPublicStoreDetails();
  assert.equal(settings.welcomeOfferModal.enabled, true);
  assert.equal(settings.welcomeOfferModal.openAfterMs, 8000);
  assert.equal(settings.welcomeOfferModal.scrollDepthPercent, 30);
  assert.equal(settings.welcomeOfferModal.frequencyDays, 7);
  assert.deepEqual(settings.welcomeOfferModal.perks, [{
    id: couponId,
    title: 'A first-order saving',
    detail: 'Use it at checkout.',
  }]);
  assert.equal('code' in settings.welcomeOfferModal.perks[0], false);
  assert.deepEqual(await resolveWelcomeOfferPerk(couponId, 3), {
    code: 'NISHREE15',
    title: 'A first-order saving',
  });
});

test('admin cannot publish a welcome offer with an inactive or unavailable coupon', async (t) => {
  t.mock.method(Coupon, 'find', () => ({
    select: () => ({ lean: async () => [] }),
  }));
  await assert.rejects(
    updateStoreDetails({
      welcomeOfferModal: {
        enabled: true,
        openAfterMs: 5000,
        scrollTriggerEnabled: true,
        scrollDepthPercent: 30,
        secondPageTriggerEnabled: true,
        exitIntentTriggerEnabled: true,
        frequencyDays: 7,
        firstTimeBuyersOnly: true,
        title: 'A little welcome, from us',
        description: 'Choose a first-order offer.',
        image: '/homepage-images/hero-traditional-portrait.webp',
        perks: [{
          couponId: '65c2a164b71e234a652e0b10',
          title: 'A first-order saving',
          detail: 'Use it at checkout.',
        }],
      },
    }, 'admin-id'),
    /currently active coupon/i,
  );
});

test('display settings preserve campaign revision while content edits create a new campaign revision', async (t) => {
  const saved = {
    welcomeOfferModal: {
      enabled: false,
      openAfterMs: 5000,
      scrollTriggerEnabled: true,
      scrollDepthPercent: 30,
      secondPageTriggerEnabled: true,
      exitIntentTriggerEnabled: true,
      frequencyDays: 7,
      firstTimeBuyersOnly: true,
      title: 'A little welcome, from us',
      description: 'Join our list and choose a first-order offer.',
      image: '/homepage-images/hero-traditional-portrait.webp',
      perks: [],
      revision: 7,
    },
  };
  t.mock.method(StoreSettings, 'findOne', () => ({ lean: async () => saved }));
  t.mock.method(StoreSettings, 'findOneAndUpdate', (_filter, update) => ({
    lean: async () => {
      saved.welcomeOfferModal = { ...saved.welcomeOfferModal, ...update.$set.welcomeOfferModal };
      return saved;
    },
  }));

  const displaySettings = await updateStoreDetails({
    welcomeOfferModal: { ...saved.welcomeOfferModal, openAfterMs: 9000, scrollDepthPercent: 55, frequencyDays: 14 },
  }, 'admin-id');
  assert.equal(displaySettings.welcomeOfferModal.revision, 7);
  assert.equal(displaySettings.welcomeOfferModal.openAfterMs, 9000);
  assert.equal(displaySettings.welcomeOfferModal.scrollDepthPercent, 55);
  assert.equal(displaySettings.welcomeOfferModal.frequencyDays, 14);

  const campaignSettings = await updateStoreDetails({
    welcomeOfferModal: { ...saved.welcomeOfferModal, title: 'A new welcome, from us' },
  }, 'admin-id');
  assert.ok(campaignSettings.welcomeOfferModal.revision > 7);
});

test('admin store settings persist and return countdown banner updates', async (t) => {
  const countdownSaleBanner = {
    enabled: true,
    title: 'Festive edit',
    message: 'A little something for your next drape.',
    endsAt: '2026-12-31T23:59:59.000Z',
    endedMessage: 'This edit has ended.',
    code: 'FESTIVE',
    actionLabel: 'Shop the edit',
    actionHref: '/shop',
  };
  let savedUpdate;
  t.mock.method(StoreSettings, 'findOneAndUpdate', (_filter, update) => {
    savedUpdate = update;
    return { lean: async () => ({ countdownSaleBanner: update.$set.countdownSaleBanner }) };
  });

  const settings = await updateStoreDetails({ countdownSaleBanner }, 'admin-id');

  assert.deepEqual(savedUpdate.$set.countdownSaleBanner, countdownSaleBanner);
  assert.deepEqual(settings.countdownSaleBanner, countdownSaleBanner);
});

test('countdown banner updates require complete enabled content and a safe action URL', () => {
  const validBanner = {
    enabled: true,
    title: 'Festive edit',
    message: 'A little something for your next drape.',
    endsAt: '2026-12-31T23:59:59.000Z',
    endedMessage: 'This edit has ended.',
    code: 'FESTIVE',
    actionLabel: 'Shop the edit',
    actionHref: '/shop',
  };

  assert.equal(updateStoreSettingsSchema.safeParse({ countdownSaleBanner: validBanner }).success, true);
  assert.equal(updateStoreSettingsSchema.safeParse({
    countdownSaleBanner: { ...validBanner, actionHref: 'javascript:alert(1)' },
  }).success, false);
  assert.equal(updateStoreSettingsSchema.safeParse({
    countdownSaleBanner: { ...validBanner, actionHref: 'shop' },
  }).success, false);
  assert.equal(updateStoreSettingsSchema.safeParse({
    countdownSaleBanner: { ...validBanner, actionHref: '//external.example' },
  }).success, false);
  assert.equal(updateStoreSettingsSchema.safeParse({
    countdownSaleBanner: { ...validBanner, actionHref: 'https://external.example/offer' },
  }).success, true);
  assert.equal(updateStoreSettingsSchema.safeParse({
    countdownSaleBanner: { ...validBanner, endsAt: 'not-a-date' },
  }).success, false);
  assert.equal(updateStoreSettingsSchema.safeParse({
    countdownSaleBanner: { ...validBanner, message: '' },
  }).success, false);
});
