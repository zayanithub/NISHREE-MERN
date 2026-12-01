import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../config/DBconfig.js";
import { reconcilePhonePePayments } from "../service/phonepeReconciliationService.js";

try {
  await connectDB();
  const result = await reconcilePhonePePayments();
  console.log("PhonePe reconciliation run completed:", result);
} catch (error) {
  console.error("PhonePe reconciliation run failed:", {
    message: error.message,
    statusCode: error.statusCode || null,
  });
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
