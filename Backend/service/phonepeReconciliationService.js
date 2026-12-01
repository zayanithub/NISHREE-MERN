import { randomUUID } from "node:crypto";

import Order from "../models/Order.js";
import Payment from "../models/Payment.js";
import PhonePeReconciliationLog from "../models/PhonePeReconciliationLog.js";
import { applyPhonePeOrderStatus } from "./phonepePaymentService.js";
import { getPhonePeClient } from "./phonepeClient.js";

const DEFAULT_MIN_AGE_MS = 5 * 60 * 1000;
const DEFAULT_LOCK_MS = 2 * 60 * 1000;
const MAX_BATCH_SIZE = 100;

const buildCandidateFilter = (now, minAgeMs) => ({
  paymentProvider: "phonepe",
  status: { $in: ["created", "pending", "authorized"] },
  phonepeActive: true,
  $or: [
    { createdAt: { $lte: new Date(now.getTime() - minAgeMs) } },
    { "metadata.expiresAt": { $lte: now } },
  ],
});

const recordLog = async (LogModel, entry) => {
  await LogModel.create({
    payment: entry.payment,
    order: entry.order,
    outcome: entry.outcome,
    providerState: entry.providerState || null,
    errorCode: entry.errorCode || null,
    checkedAt: entry.checkedAt,
  });
};

const isCandidateStillActive = (payment) =>
  payment &&
  payment.paymentProvider === "phonepe" &&
  ["created", "pending", "authorized"].includes(payment.status) &&
  payment.phonepeActive === true;

export const reconcilePhonePePayments = async ({
  now = new Date(),
  limit = 50,
  minAgeMs = DEFAULT_MIN_AGE_MS,
  lockMs = DEFAULT_LOCK_MS,
  PaymentModel = Payment,
  OrderModel = Order,
  LogModel = PhonePeReconciliationLog,
  client = null,
  applyStatus = applyPhonePeOrderStatus,
} = {}) => {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new TypeError("Reconciliation time must be a valid Date.");
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_BATCH_SIZE) {
    throw new RangeError(`Reconciliation batch limit must be between 1 and ${MAX_BATCH_SIZE}.`);
  }
  if (!Number.isInteger(minAgeMs) || minAgeMs < 0) {
    throw new RangeError("Reconciliation minimum age must be a non-negative integer.");
  }

  const candidates = await PaymentModel.find(
    buildCandidateFilter(now, minAgeMs)
  )
    .sort({ createdAt: 1, _id: 1 })
    .limit(limit)
    .lean();
  const phonePeClient = client || getPhonePeClient();
  const results = {
    checked: candidates.length,
    captured: 0,
    failed: 0,
    pending: 0,
    errors: 0,
    skipped: 0,
  };

  for (const candidate of candidates) {
    const checkedAt = new Date();
    const lockToken = randomUUID();
    let lockedPayment = null;
    let outcome = "error";
    let providerState = null;
    let errorCode = null;

    try {
      lockedPayment = await PaymentModel.findOneAndUpdate(
        {
          _id: candidate._id,
          paymentProvider: "phonepe",
          status: { $in: ["created", "pending", "authorized"] },
          phonepeActive: true,
          $or: [
            { reconciliationLockedUntil: null },
            { reconciliationLockedUntil: { $exists: false } },
            { reconciliationLockedUntil: { $lte: now } },
          ],
        },
        {
          $set: {
            reconciliationLockToken: lockToken,
            reconciliationLockedUntil: new Date(now.getTime() + lockMs),
          },
        },
        { returnDocument: "after" }
      ).lean();

      if (!lockedPayment) {
        outcome = "skipped";
        results.skipped += 1;
        continue;
      }

      const currentPayment = await PaymentModel.findById(lockedPayment._id);
      if (!isCandidateStillActive(currentPayment)) {
        outcome = "skipped";
        results.skipped += 1;
        continue;
      }

      const order = await OrderModel.findById(currentPayment.order);
      if (!order) {
        throw Object.assign(new Error("Order not found for payment."), {
          code: "ORDER_NOT_FOUND",
        });
      }

      const gatewayOrder = await phonePeClient.getOrderStatus(
        currentPayment.phonepeMerchantOrderId,
        true
      );
      providerState =
        typeof gatewayOrder?.state === "string"
          ? gatewayOrder.state
          : null;

      const result = await applyStatus(
        currentPayment,
        order,
        gatewayOrder
      );
      outcome =
        result.status === "captured"
          ? "captured"
          : result.status === "failed"
            ? "failed"
            : result.status === "pending"
              ? "pending"
              : "skipped";
      results[outcome] += 1;
    } catch (error) {
      outcome = "error";
      results.errors += 1;
      errorCode =
        typeof error?.code === "string"
          ? error.code.slice(0, 100)
          : error?.statusCode
            ? `HTTP_${error.statusCode}`
            : "RECONCILIATION_ERROR";
      console.error("PhonePe payment reconciliation failed:", {
        paymentId: String(candidate._id),
        errorCode,
      });
    } finally {
      if (lockedPayment) {
        await PaymentModel.updateOne(
          {
            _id: lockedPayment._id,
            reconciliationLockToken: lockToken,
          },
          {
            $set: {
              reconciliationLockToken: null,
              reconciliationLockedUntil: null,
              reconciliationLastCheckedAt: checkedAt,
            },
          }
        );
      }
      await recordLog(LogModel, {
        payment: candidate._id,
        order: candidate.order,
        outcome,
        providerState,
        errorCode,
        checkedAt,
      });
    }
  }

  return results;
};

export const startPhonePeReconciliationWorker = ({
  intervalMs = 5 * 60 * 1000,
  limit = 50,
} = {}) => {
  if (!Number.isInteger(intervalMs) || intervalMs < 10_000) {
    throw new RangeError("PhonePe reconciliation interval must be at least 10 seconds.");
  }

  let activeRun = null;
  const run = () => {
    if (activeRun) return activeRun;
    activeRun = (async () => {
      try {
        const result = await reconcilePhonePePayments({ limit });
        if (result.checked > 0) {
          console.info("PhonePe payment reconciliation completed:", result);
        }
      } catch (error) {
        console.error("PhonePe payment reconciliation worker failed:", {
          message: error.message,
          statusCode: error.statusCode || null,
        });
      }
    })().finally(() => {
      activeRun = null;
    });
    return activeRun;
  };

  const timer = setInterval(() => void run(), intervalMs);
  timer.unref?.();
  void run();
  return async () => {
    clearInterval(timer);
    if (activeRun) await activeRun;
  };
};
