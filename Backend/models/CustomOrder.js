import mongoose from "mongoose";

const addressSchema = new mongoose.Schema({
  fullName: { type: String, required: true, trim: true },
  phone: { type: String, required: true, trim: true },
  addressLine1: { type: String, required: true, trim: true },
  addressLine2: { type: String, default: "", trim: true },
  city: { type: String, required: true, trim: true },
  state: { type: String, required: true, trim: true },
  postalCode: { type: String, required: true, trim: true },
  country: { type: String, default: "India", trim: true },
}, { _id: false });

const customOrderSchema = new mongoose.Schema({
  orderNumber: { type: String, required: true, unique: true, trim: true },
  customer: { type: addressSchema, required: true },
  items: [{
    productName: { type: String, required: true, trim: true },
    hsnCode: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  }],
  taxableValue: { type: Number, required: true, min: 0 },
  discountAmount: { type: Number, default: 0, min: 0 },
  taxAmount: { type: Number, required: true, min: 0 },
  cgstAmount: { type: Number, default: 0, min: 0 },
  sgstAmount: { type: Number, default: 0, min: 0 },
  igstAmount: { type: Number, default: 0, min: 0 },
  shippingAmount: { type: Number, required: true, min: 0 },
  codFee: { type: Number, default: 0, min: 0 },
  platformFee: { type: Number, default: 0, min: 0 },
  totalAmount: { type: Number, required: true, min: 0 },
  paymentMethod: { type: String, enum: ["phonepe", "cod"], required: true },
  paymentStatus: { type: String, enum: ["pending", "paid", "refunded"], default: "pending" },
  orderStatus: { type: String, enum: ["confirmed", "processing", "shipped", "delivered", "cancelled", "returned"], default: "confirmed" },
  source: { type: String, enum: ["whatsapp", "instagram", "phone", "other"], default: "other" },
}, { timestamps: true, versionKey: false });

customOrderSchema.index({ createdAt: -1 });
export default mongoose.model("CustomOrder", customOrderSchema);
