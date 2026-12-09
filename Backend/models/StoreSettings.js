import mongoose from "mongoose";

const policySectionSchema = new mongoose.Schema(
  {
    content: {
      type: String,
      trim: true,
      maxlength: 12000,
      default: "",
    },
    isPublished: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false }
);

const policySchema = new mongoose.Schema(
  {
    cod: { type: policySectionSchema, default: () => ({}) },
    returns: { type: policySectionSchema, default: () => ({}) },
    refunds: { type: policySectionSchema, default: () => ({}) },
    damaged: { type: policySectionSchema, default: () => ({}) },
    shipping: { type: policySectionSchema, default: () => ({}) },
    privacy: { type: policySectionSchema, default: () => ({}) },
    terms: { type: policySectionSchema, default: () => ({}) },
  },
  { _id: false }
);

const countdownSaleBannerSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: false },
    title: { type: String, trim: true, maxlength: 80, default: "" },
    message: { type: String, trim: true, maxlength: 180, default: "" },
    endsAt: { type: String, trim: true, default: "" },
    endedMessage: { type: String, trim: true, maxlength: 120, default: "This offer has ended." },
    code: { type: String, trim: true, uppercase: true, maxlength: 32, default: "" },
    actionLabel: { type: String, trim: true, maxlength: 40, default: "" },
    actionHref: { type: String, trim: true, maxlength: 500, default: "" },
  },
  { _id: false }
);

const welcomeOfferPerkSchema = new mongoose.Schema(
  {
    couponId: { type: String, trim: true, match: /^[a-f\d]{24}$/i, required: true },
    title: { type: String, trim: true, maxlength: 60, required: true },
    detail: { type: String, trim: true, maxlength: 100, required: true },
  },
  { _id: false }
);

const welcomeOfferModalSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: false },
    openAfterMs: { type: Number, min: 1000, max: 120000, default: 5000, validate: Number.isInteger },
    scrollTriggerEnabled: { type: Boolean, default: true },
    scrollDepthPercent: { type: Number, min: 1, max: 100, default: 30, validate: Number.isInteger },
    secondPageTriggerEnabled: { type: Boolean, default: true },
    exitIntentTriggerEnabled: { type: Boolean, default: true },
    frequencyDays: { type: Number, min: 1, max: 365, default: 7, validate: Number.isInteger },
    firstTimeBuyersOnly: { type: Boolean, default: true },
    title: { type: String, trim: true, maxlength: 90, default: "A little welcome, from us" },
    description: { type: String, trim: true, maxlength: 240, default: "Join our list and choose a first-order offer." },
    image: { type: String, trim: true, maxlength: 500, default: "/homepage-images/hero-traditional-portrait.webp" },
    perks: { type: [welcomeOfferPerkSchema], default: [], validate: [(perks) => perks.length <= 3, "Choose up to three welcome offers."] },
    revision: { type: Number, min: 1, default: 1 },
  },
  { _id: false }
);

const storeSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: "main",
      unique: true,
      immutable: true,
    },
    storeName: {
      type: String,
      default: "Nishree Attire",
      trim: true,
    },
    supportEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },
    supportPhone: {
      type: String,
      trim: true,
      default: "9344901028",
    },
    businessAddress: {
      type: String,
      trim: true,
      default: "44/41, Pillaiyar Kovil 1st Street, Mambakkam, Chennai, Tamil Nadu 600127, India.",
      maxlength: 500,
    },
    whatsappNumber: {
      type: String,
      trim: true,
      default: "919344901028",
    },
    whatsappUrl: {
      type: String,
      trim: true,
      default: "https://wa.me/919344901028/?text=Hi,%20Can%20you%20send%20details%20about%20your%20products",
      maxlength: 500,
    },
    instagramUrl: {
      type: String,
      trim: true,
      default: "https://www.instagram.com/nishree_fashions/",
      maxlength: 300,
    },
    facebookUrl: {
      type: String,
      trim: true,
      default: "https://www.facebook.com/share/19KgfTEgdN/",
      maxlength: 300,
    },
    policies: {
      type: policySchema,
      default: () => ({}),
    },
    countdownSaleBanner: {
      type: countdownSaleBannerSchema,
      default: () => ({}),
    },
    welcomeOfferModal: {
      type: welcomeOfferModalSchema,
      default: () => ({}),
    },
    welcomeOfferImagePublicId: { type: String, trim: true, default: "" },
    welcomeOfferImageCleanupQueue: { type: [String], default: [] },
    currency: {
      type: String,
      enum: ["INR"],
      default: "INR",
    },
    defaultShippingCharge: {
      type: Number,
      default: 0,
      min: 0,
    },
    freeShippingThreshold: {
      type: Number,
      default: null,
      min: 0,
    },
        // Return policy
    returnsEnabled: {
      type: Boolean,
      default: true,
    },

    returnWindowDays: {
      type: Number,
      default: 7,
      min: 1,
      max: 60,
      validate: {
        validator: Number.isInteger,
        message: "Return window must be a whole number of days.",
      },
    },

    // Exchange policy
    exchangesEnabled: {
      type: Boolean,
      default: true,
    },

    exchangeWindowDays: {
      type: Number,
      default: 7,
      min: 1,
      max: 60,
      validate: {
        validator: Number.isInteger,
        message: "Exchange window must be a whole number of days.",
      },
    },
    taxRate: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    codEnabled: {
      type: Boolean,
      default: true,
    },
    maintenanceMode: {
      type: Boolean,
      default: false,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AdminUser",
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

const StoreSettings = mongoose.model(
  "StoreSettings",
  storeSettingsSchema
);

export default StoreSettings;
