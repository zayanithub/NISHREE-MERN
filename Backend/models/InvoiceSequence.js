import mongoose from "mongoose";

const invoiceSequenceSchema = new mongoose.Schema({
  year: { type: Number, required: true, unique: true },
  sequence: { type: Number, required: true, default: 0, min: 0 },
}, { versionKey: false });

export default mongoose.model("InvoiceSequence", invoiceSequenceSchema);
