import {
  createHash,
  createHmac,
  timingSafeEqual,
} from "node:crypto";

import Order from "../models/Order.js";
import Payment from "../models/Payment.js";
import Refund from "../models/Refund.js";
import PhonePeWebhookEvent from "../models/PhonePeWebhookEvent.js";
import {
  applyPhonePeOrderStatus,
} from "./phonepePaymentService.js";
import {
  reconcilePhonePeRefundStatus,
} from "./refundService.js";
import {
  getPhonePeClient,
  getPhonePeWebhookCredentials,
} from "./phonepeClient.js";

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const toPaise = (amount) => {
  const value = Number(amount);
  const paise = Math.round(value * 100);

  if (!Number.isFinite(value) || !Number.isSafeInteger(paise)) {
    throw createError("Stored payment amount is invalid.", 500);
  }

  return paise;
};

const claimWebhookEvent = async ({
  eventId,
  eventType,
  merchantOrderId,
  merchantRefundId,
}) => {
  try {
    return {
      event: await PhonePeWebhookEvent.create({
        eventId,
        eventType,
        merchantOrderId: merchantOrderId || null,
        merchantRefundId: merchantRefundId || null,
        status: "processing",
        signatureVerified: true,
      }),
      duplicate: false,
    };
  } catch (error) {
    if (error.code !== 11000) {
      throw error;
    }
  }

  const existing = await PhonePeWebhookEvent.findOne({ eventId });
  if (!existing) {
    throw createError(
      "PhonePe webhook event could not be claimed. Retry delivery.",
      503
    );
  }

  if (existing.status === "processed") {
    return { event: existing, duplicate: true };
  }

  const stale =
    existing.status === "processing" &&
    Date.now() - new Date(existing.updatedAt).getTime() >
      5 * 60 * 1000;

  if (existing.status !== "failed" && !stale) {
    throw createError(
      "This PhonePe webhook event is already being processed. Retry shortly.",
      503
    );
  }

  const claimed = await PhonePeWebhookEvent.findOneAndUpdate(
    {
      _id: existing._id,
      status: existing.status,
      updatedAt: existing.updatedAt,
    },
    {
      $set: {
        eventType,
        merchantOrderId: merchantOrderId || null,
        merchantRefundId: merchantRefundId || null,
        status: "processing",
        signatureVerified: true,
        lastError: null,
      },
      $inc: { attempts: 1 },
    },
    { returnDocument: "after", runValidators: true }
  );

  if (!claimed) {
    throw createError(
      "This PhonePe webhook event is being processed elsewhere. Retry shortly.",
      503
    );
  }

  return { event: claimed, duplicate: false };
};

const processOrderCallback = async (callback, eventId) => {
  const merchantOrderId = callback.payload?.merchantOrderId;
  if (
    typeof merchantOrderId !== "string" ||
    !merchantOrderId ||
    !Number.isSafeInteger(Number(callback.payload?.amount))
  ) {
    throw createError(
      "PhonePe order callback is missing its merchant order ID or amount.",
      400
    );
  }

  const payment = await Payment.findOne({
    paymentProvider: "phonepe",
    phonepeMerchantOrderId: merchantOrderId,
  });

  if (!payment) {
    throw createError(
      "No local payment matches this PhonePe merchant order.",
      404
    );
  }

  if (Number(callback.payload.amount) !== toPaise(payment.amount)) {
    throw createError(
      "PhonePe callback amount does not match the stored payment.",
      409
    );
  }

  if (
    callback.payload.orderId &&
    payment.phonepeOrderId &&
    callback.payload.orderId !== payment.phonepeOrderId
  ) {
    throw createError(
      "PhonePe callback order reference does not match the stored payment.",
      409
    );
  }

  const order = await Order.findById(payment.order);
  if (!order) {
    throw createError("Order not found for PhonePe payment.", 404);
  }

  const status = await getPhonePeClient().getOrderStatus(
    merchantOrderId,
    true
  );

  return applyPhonePeOrderStatus(payment, order, status, { eventId });
};

const processRefundCallback = async (callback) => {
  const payload = callback.payload || {};
  const merchantRefundId = payload.merchantRefundId;
  const originalMerchantOrderId = payload.originalMerchantOrderId;

  if (
    typeof merchantRefundId !== "string" ||
    !merchantRefundId ||
    typeof originalMerchantOrderId !== "string" ||
    !originalMerchantOrderId ||
    !Number.isSafeInteger(Number(payload.amount))
  ) {
    throw createError(
      "PhonePe refund callback is missing required refund references or amount.",
      400
    );
  }

  const refund = await Refund.findOne({
    phonepeMerchantRefundId: merchantRefundId,
  });
  if (!refund) {
    throw createError(
      "No local refund matches this PhonePe merchant refund.",
      404
    );
  }

  const payment = await Payment.findById(refund.payment).lean();
  if (
    !payment ||
    payment.paymentProvider !== "phonepe" ||
    payment.phonepeMerchantOrderId !== originalMerchantOrderId ||
    Number(payload.amount) !== toPaise(refund.amount)
  ) {
    throw createError(
      "PhonePe refund callback details do not match the stored refund and payment.",
      409
    );
  }

  const status = await getPhonePeClient().getRefundStatus(
    merchantRefundId
  );

  if (
    status.merchantRefundId !== merchantRefundId ||
    status.originalMerchantOrderId !== originalMerchantOrderId ||
    Number(status.amount) !== toPaise(refund.amount)
  ) {
    throw createError(
      "PhonePe refund status does not match the stored refund.",
      409
    );
  }

  return reconcilePhonePeRefundStatus(refund._id, status);
};

const orderCallbackTypes = new Set([
  "checkout.order.completed",
  "checkout.order.failed",
  "pg.order.completed",
  "pg.order.failed",
  "pg.transaction.authorized",
]);

const refundCallbackTypes = new Set([
  "pg.refund.completed",
  "pg.refund.failed",
]);

const verifyPhonePeWebhookHmac = ({
  rawBody,
  checksumKeyId,
  checksumSignature,
  keyId,
  secret,
}) => {
  if (!Buffer.isBuffer(rawBody) || rawBody.length === 0) {
    return false;
  }

  if (
    typeof checksumKeyId !== "string" ||
    typeof checksumSignature !== "string"
  ) {
    return false;
  }

  const signature = checksumSignature.trim();
  if (
    checksumKeyId.trim() !== keyId ||
    !/^[a-f\d]{64}$/i.test(signature)
  ) {
    return false;
  }

  const expected = createHmac("sha256", secret)
    .update(rawBody)
    .digest();
  const received = Buffer.from(signature, "hex");

  return (
    received.length === expected.length &&
    timingSafeEqual(received, expected)
  );
};

const verifyPhonePeWebhookSha = ({
  rawBody,
  authorization,
  username,
  password,
}) => {
  if (
    !Buffer.isBuffer(rawBody) ||
    rawBody.length === 0 ||
    typeof authorization !== "string"
  ) {
    return false;
  }

  const provided = authorization.trim();
  if (!/^[a-f\d]{64}$/i.test(provided)) return false;

  const expected = createHash("sha256")
    .update(`${username}:${password}`, "utf8")
    .digest();
  const received = Buffer.from(provided, "hex");
  return (
    received.length === expected.length &&
    timingSafeEqual(received, expected)
  );
};

const verifyPhonePeWebhookAuthentication = ({
  rawBody,
  checksumKeyId,
  checksumSignature,
  authorization,
}) => {
  const credentials = getPhonePeWebhookCredentials();
  if (credentials.authType === "HMAC") {
    return verifyPhonePeWebhookHmac({
      rawBody,
      checksumKeyId,
      checksumSignature,
      keyId: credentials.keyId,
      secret: credentials.secret,
    });
  }

  return verifyPhonePeWebhookSha({
    rawBody,
    authorization,
    username: credentials.username,
    password: credentials.password,
  });
};

export const processPhonePeWebhook = async ({
  rawBody,
  checksumKeyId,
  checksumSignature,
  authorization,
}) => {
  if (!Buffer.isBuffer(rawBody) || rawBody.length === 0) {
    throw createError(
      "A valid raw PhonePe webhook body is required.",
      400
    );
  }

  if (
    !verifyPhonePeWebhookAuthentication({
      rawBody,
      checksumKeyId,
      checksumSignature,
      authorization,
    })
  ) {
    throw createError("PhonePe webhook authentication failed.", 401);
  }

  let callback;

  try {
    callback = JSON.parse(rawBody.toString("utf8"));
  } catch {
    throw createError("PhonePe webhook payload is invalid JSON.", 400);
  }

  const eventType =
    typeof callback?.event === "string"
      ? callback.event.trim().toLowerCase()
      : null;
  if (
    typeof eventType !== "string" ||
    !eventType ||
    !callback?.payload ||
    typeof callback.payload !== "object"
  ) {
    throw createError(
      "PhonePe webhook payload is invalid.",
      400
    );
  }

  const eventId = createHash("sha256")
    .update(rawBody)
    .digest("hex");
  const merchantOrderId =
    callback.payload.merchantOrderId || null;
  const merchantRefundId =
    callback.payload.merchantRefundId || null;
  const { event, duplicate } = await claimWebhookEvent({
    eventId,
    eventType,
    merchantOrderId,
    merchantRefundId,
  });

  if (duplicate) {
    return { duplicate: true, eventId };
  }

  try {
    if (orderCallbackTypes.has(eventType)) {
      await processOrderCallback(callback, eventId);
    } else if (refundCallbackTypes.has(eventType)) {
      await processRefundCallback(callback);
    }

    event.status = "processed";
    event.processedAt = new Date();
    event.lastError = null;
    await event.save();

    return {
      duplicate: false,
      eventId,
      eventType,
    };
  } catch (error) {
    event.status = "failed";
    event.lastError = String(error.message || "Webhook processing failed.")
      .slice(0, 500);
    await event.save();
    throw error;
  }
};
