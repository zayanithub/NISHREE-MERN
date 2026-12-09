import { z } from "zod";

const optionalUrl = z.string().trim().max(500).url().or(z.literal(""));
const policySectionSchema = z.object({
  content: z.string().trim().max(12000),
  isPublished: z.boolean(),
}).strict();
const policiesSchema = z.object({
  cod: policySectionSchema.optional(),
  returns: policySectionSchema.optional(),
  refunds: policySectionSchema.optional(),
  damaged: policySectionSchema.optional(),
  shipping: policySectionSchema.optional(),
  privacy: policySectionSchema.optional(),
  terms: policySectionSchema.optional(),
}).strict();
const safeActionHref = z.string().trim().max(500).refine((value) => {
  if (!value) return true;
  try {
    const url = new URL(value, "https://nishree.invalid");
    return url.protocol === "https:"
      && (
        (url.origin === "https://nishree.invalid" && value.startsWith("/") && !value.startsWith("//"))
        || value.startsWith("https://")
      );
  } catch {
    return false;
  }
}, "Use a storefront path or a secure HTTPS link.");
const countdownSaleBannerSchema = z.object({
  enabled: z.boolean(),
  title: z.string().trim().max(80),
  message: z.string().trim().max(180),
  endsAt: z.string().trim().max(40).refine((value) => !value || Number.isFinite(Date.parse(value)), "Enter a valid offer end date."),
  endedMessage: z.string().trim().max(120),
  code: z.string().trim().max(32),
  actionLabel: z.string().trim().max(40),
  actionHref: safeActionHref,
}).strict().superRefine((banner, context) => {
  if (!banner.enabled) return;
  for (const [field, label] of [["title", "Title"], ["message", "Message"], ["endsAt", "End date"]]) {
    if (!banner[field]) {
      context.addIssue({ code: "custom", path: [field], message: `${label} is required when the banner is enabled.` });
    }
  }
  if (banner.actionHref && !banner.actionLabel) {
    context.addIssue({ code: "custom", path: ["actionLabel"], message: "Add a label for the offer link." });
  }
});
const welcomeOfferPerkSchema = z.object({
  couponId: z.string().trim().regex(/^[a-f\d]{24}$/i, "Choose a valid coupon."),
  title: z.string().trim().min(1).max(60),
  detail: z.string().trim().min(1).max(100),
}).strict();
const welcomeImagePath = z.string().trim().max(500).refine((value) => {
  if (
    /^\/(?:homepage-images|product-images|optimized)\/[A-Za-z0-9._/-]+\.(?:avif|gif|jpe?g|png|webp)$/i.test(value)
    && !value.includes("..")
  ) return true;

  try {
    const url = new URL(value);
    return url.protocol === "https:"
      && url.hostname === "res.cloudinary.com"
      && /^\/[a-z0-9_-]+\/image\/upload\/.+\.(?:avif|gif|jpe?g|png|webp)$/i.test(url.pathname);
  } catch {
    return false;
  }
}, "Use a Nishree storefront image or an uploaded Cloudinary image.");
const welcomeOfferModalSchema = z.object({
  enabled: z.boolean(),
  openAfterMs: z.number().int().min(1000).max(120000),
  scrollTriggerEnabled: z.boolean(),
  scrollDepthPercent: z.number().int().min(1).max(100),
  secondPageTriggerEnabled: z.boolean(),
  exitIntentTriggerEnabled: z.boolean(),
  frequencyDays: z.number().int().min(1).max(365),
  firstTimeBuyersOnly: z.boolean(),
  title: z.string().trim().min(1).max(90),
  description: z.string().trim().min(1).max(240),
  image: welcomeImagePath,
  perks: z.array(welcomeOfferPerkSchema).max(3),
}).strict().superRefine((offer, context) => {
  const couponIds = offer.perks.map((perk) => perk.couponId.toLowerCase());
  if (new Set(couponIds).size !== couponIds.length) {
    context.addIssue({ code: "custom", path: ["perks"], message: "Each welcome offer must use a different coupon." });
  }
  if (offer.enabled && !offer.perks.length) {
    context.addIssue({ code: "custom", path: ["perks"], message: "Add at least one coupon before publishing the welcome offer." });
  }
});

export const updateStoreSettingsSchema = z.object({
  storeName: z.string().trim().min(1).max(100).optional(),
  supportEmail: z.string().trim().email().max(254).optional(),
  supportPhone: z.string().trim().min(5).max(30).optional(),
  businessAddress: z.string().trim().min(10).max(500).optional(),
  whatsappNumber: z.string().trim().min(8).max(20).optional(),
  whatsappUrl: optionalUrl.optional(),
  instagramUrl: optionalUrl.optional(),
  facebookUrl: optionalUrl.optional(),
  policies: policiesSchema.optional(),
  countdownSaleBanner: countdownSaleBannerSchema.optional(),
  welcomeOfferModal: welcomeOfferModalSchema.optional(),
}).strict().refine((data) => Object.keys(data).length > 0, {
  message: "Provide at least one store detail to update.",
});
