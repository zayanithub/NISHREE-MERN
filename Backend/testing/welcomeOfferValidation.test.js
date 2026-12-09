import assert from "node:assert/strict";
import test from "node:test";
import { newsletterSubscriptionSchema } from "../validations/newsletterValidation.js";
import { updateStoreSettingsSchema } from "../validations/storeSettingsValidation.js";

const couponId = "65c2a164b71e234a652e0b10";
const welcomeOffer = {
  enabled: true,
  openAfterMs: 5000,
  scrollTriggerEnabled: true,
  scrollDepthPercent: 30,
  secondPageTriggerEnabled: true,
  exitIntentTriggerEnabled: true,
  frequencyDays: 7,
  firstTimeBuyersOnly: true,
  title: "A little welcome, from us",
  description: "Choose an offer for your first Nishree Attire order.",
  image: "/homepage-images/hero-traditional-portrait.webp",
  perks: [{ couponId, title: "A first-order saving", detail: "Use this code at checkout." }],
};

test("welcome offer settings accept local Nishree imagery and coupon-backed choices", () => {
  assert.equal(updateStoreSettingsSchema.safeParse({ welcomeOfferModal: welcomeOffer }).success, true);
});

test("welcome offer settings accept uploaded imagery and configurable display rules", () => {
  assert.equal(updateStoreSettingsSchema.safeParse({
    welcomeOfferModal: {
      ...welcomeOffer,
      image: "https://res.cloudinary.com/nishree/image/upload/v123/welcome.webp",
    },
  }).success, true);
  assert.equal(updateStoreSettingsSchema.safeParse({
    welcomeOfferModal: { ...welcomeOffer, openAfterMs: 8000, scrollDepthPercent: 65, frequencyDays: 14 },
  }).success, true);
  assert.equal(updateStoreSettingsSchema.safeParse({
    welcomeOfferModal: { ...welcomeOffer, openAfterMs: 121000 },
  }).success, false);
  assert.equal(updateStoreSettingsSchema.safeParse({
    welcomeOfferModal: { ...welcomeOffer, scrollDepthPercent: 0 },
  }).success, false);
});

test("published welcome offers require at least one choice and an accepted image reference", () => {
  assert.equal(updateStoreSettingsSchema.safeParse({
    welcomeOfferModal: { ...welcomeOffer, perks: [] },
  }).success, false);
  assert.equal(updateStoreSettingsSchema.safeParse({
    welcomeOfferModal: { ...welcomeOffer, image: "https://example.com/image.jpg" },
  }).success, false);
});

test("welcome offers cannot use the same coupon more than once", () => {
  assert.equal(updateStoreSettingsSchema.safeParse({
    welcomeOfferModal: {
      ...welcomeOffer,
      perks: [
        welcomeOffer.perks[0],
        { ...welcomeOffer.perks[0], title: "Another title" },
      ],
    },
  }).success, false);
});

test("welcome subscription requires consent and a configured perk identifier", () => {
  assert.equal(newsletterSubscriptionSchema.safeParse({
    email: "reader@example.com",
    consent: true,
    source: "welcome",
    perkId: couponId,
    offerRevision: 1,
  }).success, true);
  assert.equal(newsletterSubscriptionSchema.safeParse({
    email: "reader@example.com",
    consent: true,
    source: "welcome",
  }).success, false);
  assert.equal(newsletterSubscriptionSchema.safeParse({
    email: "reader@example.com",
    consent: false,
    source: "welcome",
    perkId: couponId,
    offerRevision: 1,
  }).success, false);
});
