import InvoiceSequence from "../models/InvoiceSequence.js";

export default async function generateInvoiceNumber(prefix = "INV", date = new Date()) {
  const year = date.getFullYear();
  let counter;
  try {
    counter = await InvoiceSequence.findOneAndUpdate(
      { year },
      { $inc: { sequence: 1 } },
      { upsert: true, new: true },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
    counter = await InvoiceSequence.findOneAndUpdate({ year }, { $inc: { sequence: 1 } }, { new: true });
  }
  return `${prefix}-${year}-${String(counter.sequence).padStart(4, "0")}`;
}
