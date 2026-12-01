import mongoose from "mongoose";

const taxSettingsSchema = new mongoose.Schema({
  key: { type: String, enum: ["store"], default: "store", unique: true },
  storeName: { type: String, default: "Nishree Attire", trim: true },
  address: { type: String, default: "", trim: true },
  state: { type: String, default: "Tamil Nadu", trim: true },
  gstin: { type: String, default: "", trim: true, uppercase: true },
  taxConfigurationConfirmed: { type: Boolean, default: false },
  invoiceIssuanceConfirmed: { type: Boolean, default: false },
  gstRate: { type: Number, default: 5, min: 0, max: 100 },
  hsnCodes: {
    cotton: { type: String, default: "5208 / 5209" },
    silk: { type: String, default: "5007" },
    synthetic: { type: String, default: "5407 / 5408" },
  },
  delivery: {
    localMin: { type: Number, default: 70, min: 0 },
    localMax: { type: Number, default: 80, min: 0 },
    interstateMin: { type: Number, default: 80, min: 0 },
    interstateMax: { type: Number, default: 100, min: 0 },
  },
  codFee: { type: Number, default: 65, min: 0 },
  platformFeeRate: { type: Number, default: 3, min: 0, max: 100 },
  invoicePrefix: { type: String, default: "INV", trim: true, uppercase: true },
}, { timestamps: true, versionKey: false });

export default mongoose.model("TaxSettings", taxSettingsSchema);
