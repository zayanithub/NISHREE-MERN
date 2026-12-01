import mongoose from "mongoose";

const phonePeWebhookEventSchema = new mongoose.Schema(
  {
    eventId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64,
    },

    eventType: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    merchantOrderId: {
      type: String,
      default: null,
      trim: true,
    },

    merchantRefundId: {
      type: String,
      default: null,
      trim: true,
    },

    status: {
      type: String,
      enum: ["processing", "processed", "failed"],
      default: "processing",
      required: true,
      index: true,
    },

    signatureVerified: {
      type: Boolean,
      default: false,
    },

    attempts: {
      type: Number,
      default: 1,
      min: 1,
    },

    lastError: {
      type: String,
      default: null,
      maxlength: 500,
    },

    processedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

phonePeWebhookEventSchema.index(
  { eventId: 1 },
  { unique: true }
);
phonePeWebhookEventSchema.index({ status: 1, createdAt: -1 });

const PhonePeWebhookEvent = mongoose.model(
  "PhonePeWebhookEvent",
  phonePeWebhookEventSchema
);

export default PhonePeWebhookEvent;
