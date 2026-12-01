import mongoose from "mongoose";

const creditNoteSchema = new mongoose.Schema({
  creditNoteNumber: { type: String, required: true, unique: true, trim: true },
  invoice: { type: mongoose.Schema.Types.ObjectId, ref: "Invoice", required: true },
  order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", default: null },
  customOrder: { type: mongoose.Schema.Types.ObjectId, ref: "CustomOrder", default: null },
  reason: { type: String, required: true, trim: true, maxlength: 500 },
  taxableValue: { type: Number, required: true, min: 0 },
  cgstAmount: { type: Number, default: 0, min: 0 },
  sgstAmount: { type: Number, default: 0, min: 0 },
  igstAmount: { type: Number, default: 0, min: 0 },
  totalAmount: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ["draft", "issued"], default: "draft" },
  issuedAt: { type: Date, default: null },
}, { timestamps: true, versionKey: false });

creditNoteSchema.index({ invoice: 1, createdAt: -1 });
export default mongoose.model("CreditNote", creditNoteSchema);
