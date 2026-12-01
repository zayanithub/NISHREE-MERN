import mongoose from "mongoose";

const phonePeReconciliationLogSchema = new mongoose.Schema(
  {
    payment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Payment",
      required: true,
      index: true,
    },
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      index: true,
    },
    outcome: {
      type: String,
      enum: ["captured", "failed", "pending", "error", "skipped"],
      required: true,
    },
    providerState: {
      type: String,
      default: null,
      maxlength: 40,
    },
    errorCode: {
      type: String,
      default: null,
      maxlength: 100,
    },
    checkedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { timestamps: true, versionKey: false }
);

phonePeReconciliationLogSchema.index({ checkedAt: -1 });

export default mongoose.model(
  "PhonePeReconciliationLog",
  phonePeReconciliationLogSchema
);
