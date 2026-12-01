import mongoose from "mongoose";

const shippingLabelSchema = new mongoose.Schema({
  order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", default: null },
  customOrder: { type: mongoose.Schema.Types.ObjectId, ref: "CustomOrder", default: null },
  invoice: { type: mongoose.Schema.Types.ObjectId, ref: "Invoice", required: true },
  trackingNumber: { type: String, trim: true, default: "" },
  layout: { type: String, enum: ["thermal-4x6", "a4"], default: "thermal-4x6" },
}, { timestamps: true, versionKey: false });

shippingLabelSchema.index({ invoice: 1 }, { unique: true });
export default mongoose.model("ShippingLabel", shippingLabelSchema);
