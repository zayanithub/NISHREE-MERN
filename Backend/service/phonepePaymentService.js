import { randomUUID } from "node:crypto";
import {
  StandardCheckoutPayRequest,
} from "@phonepe-pg/pg-sdk-node";

import Order from "../models/Order.js";
import Payment from "../models/Payment.js";
import { emitCustomerNotification } from "./notificationService.js";
import { redeemCouponForOrder } from "./couponService.js";
import { getPhonePeClient, getPhonePeRedirectUrl } from "./phonepeClient.js";

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const isValidObjectId = (value) =>
  typeof value === "string" && /^[a-f\d]{24}$/i.test(value);

const validateObjectId = (value, label) => {
  if (!isValidObjectId(String(value ?? ""))) {
    throw createError(`Invalid ${label}.`, 400);
  }

  return String(value);
};

const validateIdempotencyKey = (value) => {
  if (
    typeof value !== "string" ||
    value.length < 8 ||
    value.length > 128 ||
    !/^[A-Za-z0-9._:-]+$/.test(value)
  ) {
    throw createError(
      "A valid Idempotency-Key header is required.",
      400
    );
  }

  return value;
};

const rupeesToPaise = (amount) => {
  const value = Number(amount);
  const paise = Math.round(value * 100);

  if (
    !Number.isFinite(value) ||
    value <= 0 ||
    !Number.isSafeInteger(paise) ||
    paise < 100
  ) {
    throw createError(
      "PhonePe payments must be at least ₹1.00.",
      400
    );
  }

  return paise;
};

const formatPayment = (payment) => ({
  _id: String(payment._id),
  order: String(payment.order),
  paymentMethod: payment.paymentMethod,
  paymentProvider: payment.paymentProvider,
  amount: payment.amount,
  currency: payment.currency,
  status: payment.status,
  phonepeMerchantOrderId: payment.phonepeMerchantOrderId ?? null,
  phonepeOrderId: payment.phonepeOrderId ?? null,
  phonepeTransactionId: payment.phonepeTransactionId ?? null,
  paidAt: payment.paidAt,
  failedAt: payment.failedAt,
  failureCode: payment.failureCode,
  failureMessage: payment.failureMessage,
  createdAt: payment.createdAt,
  updatedAt: payment.updatedAt,
});

const buildCheckoutResponse = (payment) => {
  if (!payment.phonepeRedirectUrl) {
    throw createError(
      "PhonePe checkout is not available for this payment attempt.",
      409
    );
  }

  return {
    payment: formatPayment(payment),
    checkout: {
      redirectUrl: payment.phonepeRedirectUrl,
    },
  };
};

const isAlreadyPaid = (status) =>
  ["captured", "partially_refunded", "refunded"].includes(status);

const createMerchantOrderId = () =>
  `nia_${randomUUID()}`;

const recordInitializationFailure = async (payment, order) => {
  payment.status = "failed";
  payment.phonepeActive = false;
  payment.failedAt = new Date();
  payment.failureCode = "PHONEPE_ORDER_CREATION_FAILED";
  payment.failureMessage =
    "Unable to initialize the online payment.";
  await payment.save();

  await Order.updateOne(
    {
      _id: order._id,
      orderStatus: "pending_payment",
      paymentStatus: { $in: ["pending", "failed"] },
    },
    { $set: { paymentStatus: "failed" } }
  );
};

const createPhonePeInitializationError = (error) => {
  const providerStatusCode = Number(
    error?.statusCode ??
    error?.httpStatusCode ??
    error?.response?.status
  );
  const errorCode = String(
    error?.code ??
    error?.response?.data?.code ??
    ""
  );

  if (providerStatusCode === 401 || errorCode === "401") {
    return createError(
      "PhonePe rejected the configured credentials. Check that PHONEPE_CLIENT_ID, PHONEPE_CLIENT_SECRET, and PHONEPE_CLIENT_VERSION belong to the selected PHONEPE_ENV.",
      502
    );
  }

  if (providerStatusCode === 403 || errorCode === "403") {
    return createError(
      "PhonePe denied checkout access for this merchant configuration. Check the merchant account and selected environment.",
      502
    );
  }

  if (providerStatusCode === 429 || providerStatusCode >= 500) {
    return createError(
      "PhonePe is temporarily unavailable. Please retry checkout shortly.",
      502
    );
  }

  return createError(
    "Unable to initialize PhonePe checkout. Please check the server logs and retry with a new payment attempt.",
    502
  );
};

export const createPhonePePaymentOrder = async (
  userId,
  orderId,
  idempotencyKey
) => {
  const validatedUserId = validateObjectId(userId, "customer ID");
  const validatedOrderId = validateObjectId(orderId, "order ID");
  const validatedIdempotencyKey =
    validateIdempotencyKey(idempotencyKey);

  const existingIdempotentPayment = await Payment.findOne({
    idempotencyKey: validatedIdempotencyKey,
  }).select("+phonepeRedirectUrl");

  if (existingIdempotentPayment) {
    if (
      String(existingIdempotentPayment.user) !== validatedUserId ||
      String(existingIdempotentPayment.order) !== validatedOrderId ||
      existingIdempotentPayment.paymentProvider !== "phonepe"
    ) {
      throw createError(
        "This idempotency key has already been used for another payment request.",
        409
      );
    }

    if (existingIdempotentPayment.status === "pending") {
      return buildCheckoutResponse(existingIdempotentPayment);
    }

    if (isAlreadyPaid(existingIdempotentPayment.status)) {
      throw createError("This payment has already completed.", 409);
    }

    if (existingIdempotentPayment.status === "failed") {
      throw createError(
        "This payment attempt has ended. Use a new idempotency key to retry.",
        409
      );
    }

    throw createError(
      "Payment initialization is already in progress. Please retry shortly.",
      409
    );
  }

  const order = await Order.findOne({
    _id: validatedOrderId,
    user: validatedUserId,
  });

  if (!order) {
    throw createError("Order not found.", 404);
  }

  if (order.paymentMethod === "razorpay") {
    if (!["pending", "failed"].includes(order.paymentStatus)) {
      throw createError(
        "This legacy order cannot be moved to PhonePe because its payment is not pending.",
        409
      );
    }

    const activeLegacyPayment = await Payment.findOne({
      order: order._id,
      paymentProvider: "razorpay",
      status: {
        $in: [
          "created",
          "pending",
          "authorized",
          "captured",
          "partially_refunded",
          "refunded",
        ],
      },
    }).lean();

    if (activeLegacyPayment) {
      throw createError(
        "This order still has an active or completed legacy payment and cannot be charged again.",
        409
      );
    }

    const migratedOrder = await Order.findOneAndUpdate(
      {
        _id: order._id,
        user: validatedUserId,
        paymentMethod: "razorpay",
        orderStatus: "pending_payment",
        paymentStatus: { $in: ["pending", "failed"] },
      },
      { $set: { paymentMethod: "phonepe", paymentStatus: "pending" } },
      { returnDocument: "after", runValidators: true }
    );

    if (!migratedOrder) {
      throw createError(
        "This order changed while switching its payment method. Refresh and retry.",
        409
      );
    }

    order.paymentMethod = migratedOrder.paymentMethod;
    order.paymentStatus = migratedOrder.paymentStatus;
  }

  if (order.paymentMethod !== "phonepe") {
    throw createError(
      "This order was not created for PhonePe payment.",
      409
    );
  }

  if (order.orderStatus !== "pending_payment") {
    throw createError("This order is not waiting for payment.", 409);
  }

  if (isAlreadyPaid(order.paymentStatus)) {
    throw createError("This order already has a completed payment.", 409);
  }

  if (!["pending", "failed"].includes(order.paymentStatus)) {
    throw createError(
      "This order is not eligible for a new payment attempt.",
      409
    );
  }

  const amount = rupeesToPaise(order.totalAmount);
  const activePayment = await Payment.findOne({
    order: order._id,
    user: validatedUserId,
    paymentProvider: "phonepe",
    status: { $in: ["created", "pending", "authorized"] },
  })
    .select("+phonepeRedirectUrl")
    .sort({ createdAt: -1 });

  if (activePayment) {
    if (
      activePayment.status === "pending" &&
      activePayment.phonepeRedirectUrl
    ) {
      return buildCheckoutResponse(activePayment);
    }

    throw createError(
      "Another PhonePe payment attempt is still active. Check its status before retrying.",
      409
    );
  }

  const phonepe = getPhonePeClient();
  getPhonePeRedirectUrl("configuration-check");
  const merchantOrderId = createMerchantOrderId();
  let payment;
  try {
    payment = await Payment.create({
      order: order._id,
      user: validatedUserId,
      paymentMethod: "phonepe",
      paymentProvider: "phonepe",
      amount: order.totalAmount,
      currency: "INR",
      status: "created",
      phonepeActive: true,
      idempotencyKey: validatedIdempotencyKey,
      phonepeMerchantOrderId: merchantOrderId,
    });
  } catch (error) {
    if (error.code !== 11000) throw error;

    const sameKeyPayment = await Payment.findOne({
      idempotencyKey: validatedIdempotencyKey,
      user: validatedUserId,
      order: validatedOrderId,
      paymentProvider: "phonepe",
    }).select("+phonepeRedirectUrl");

    if (sameKeyPayment?.status === "pending") {
      return buildCheckoutResponse(sameKeyPayment);
    }

    const activePhonePePayment = await Payment.findOne({
      order: validatedOrderId,
      user: validatedUserId,
      paymentProvider: "phonepe",
      phonepeActive: true,
      status: { $in: ["created", "pending", "authorized"] },
    })
      .select("+phonepeRedirectUrl")
      .sort({ createdAt: -1 });

    if (
      activePhonePePayment?.status === "pending" &&
      activePhonePePayment.phonepeRedirectUrl
    ) {
      return buildCheckoutResponse(activePhonePePayment);
    }

    throw createError(
      "A PhonePe payment attempt is already being initialized for this order. Retry shortly.",
      409
    );
  }

  try {
    const request = StandardCheckoutPayRequest.builder()
      .merchantOrderId(merchantOrderId)
      .amount(amount)
      .redirectUrl(getPhonePeRedirectUrl(payment._id))
      .build();

    const gatewayOrder = await phonepe.pay(request);

    if (
      gatewayOrder?.state !== "PENDING" ||
      typeof gatewayOrder.redirectUrl !== "string" ||
      !gatewayOrder.redirectUrl
    ) {
      throw new Error("PhonePe returned an invalid checkout response.");
    }

    payment.phonepeOrderId = gatewayOrder.orderId;
    payment.phonepeRedirectUrl = gatewayOrder.redirectUrl;
    payment.status = "pending";
    payment.metadata = {
      gatewayState: gatewayOrder.state,
      expiresAt: gatewayOrder.expireAt ?? null,
    };
    await payment.save();

    return buildCheckoutResponse(payment);
  } catch (error) {
    await recordInitializationFailure(payment, order);
    const providerStatusCode = Number(
      error?.statusCode ??
      error?.httpStatusCode ??
      error?.response?.status
    );
    console.error("PhonePe payment initialization failed:", {
      errorType:
        typeof error?.type === "string"
          ? error.type
          : typeof error?.name === "string"
            ? error.name
            : "UnknownError",
      code: error?.code || error?.response?.data?.code || null,
      statusCode: Number.isInteger(providerStatusCode)
        ? providerStatusCode
        : null,
    });

    if (error.statusCode) {
      throw error;
    }

    throw createPhonePeInitializationError(error);
  }
};

const validateGatewayOrder = (payment, gatewayOrder) => {
  const expectedAmount = rupeesToPaise(payment.amount);

  if (
    !gatewayOrder ||
    (gatewayOrder.merchantOrderId &&
      gatewayOrder.merchantOrderId !== payment.phonepeMerchantOrderId) ||
    Number(gatewayOrder.amount) !== expectedAmount ||
    !["COMPLETED", "FAILED", "PENDING"].includes(gatewayOrder.state)
  ) {
    throw createError(
      "PhonePe order status does not match the stored payment.",
      409
    );
  }

  if (
    payment.phonepeOrderId &&
    gatewayOrder.orderId &&
    payment.phonepeOrderId !== gatewayOrder.orderId
  ) {
    throw createError(
      "PhonePe order reference does not match the stored payment.",
      409
    );
  }
};

const getCompletedTransaction = (gatewayOrder) =>
  (gatewayOrder.paymentDetails || [])
    .filter((detail) => detail.state === "COMPLETED")
    .at(-1);

export const applyPhonePeOrderStatus = async (
  payment,
  order,
  gatewayOrder,
  { eventId = null } = {}
) => {
  validateGatewayOrder(payment, gatewayOrder);

  const existingMetadata =
    payment.metadata &&
    typeof payment.metadata === "object" &&
    !Array.isArray(payment.metadata)
      ? payment.metadata
      : {};

  payment.phonepeOrderId =
    payment.phonepeOrderId || gatewayOrder.orderId;
  payment.metadata = {
    ...existingMetadata,
    ...(eventId ? { lastWebhookEventId: eventId } : {}),
    lastGatewayState: gatewayOrder.state,
    lastStatusCheckedAt: new Date().toISOString(),
  };

  if (gatewayOrder.state === "COMPLETED") {
    const completedTransaction = getCompletedTransaction(gatewayOrder);
    if (
      !completedTransaction ||
      !completedTransaction.transactionId
    ) {
      throw createError(
        "PhonePe reported a completed order without a verified transaction reference.",
        409
      );
    }

    const otherCapturedPayment = await Payment.findOne({
      order: order._id,
      status: "captured",
      _id: { $ne: payment._id },
    }).lean();

    payment.status = "captured";
    payment.phonepeActive = false;
    payment.phonepeTransactionId =
      completedTransaction.transactionId;
    payment.paidAt = payment.paidAt || new Date();
    payment.failedAt = null;
    payment.failureCode = null;
    payment.failureMessage = null;
    if (otherCapturedPayment) {
      payment.metadata = {
        ...payment.metadata,
        reconciliationRequired: true,
        reconciliationReason:
          "another_payment_for_order_is_already_captured",
      };
      await payment.save();
      throw createError(
        "Another payment is already captured for this order. The additional payment requires reconciliation.",
        409
      );
    }
    await payment.save();

    if (order.orderStatus === "cancelled") {
      order.paymentStatus = "paid";
      order.notes = [
        order.notes || "",
        `[Payment reconciliation required: PhonePe captured payment ${completedTransaction.transactionId} after order cancellation.]`,
      ]
        .filter(Boolean)
        .join("\n")
        .slice(0, 1000);
      await order.save();
      return {
        payment: formatPayment(payment),
        order: order.toObject(),
        status: "captured",
      };
    }

    const now = new Date();
    const updatedOrder = await Order.findOneAndUpdate(
      {
        _id: order._id,
        paymentMethod: "phonepe",
        orderStatus: { $in: ["pending_payment", "confirmed"] },
        paymentStatus: {
          $in: ["pending", "authorized", "failed", "paid"],
        },
      },
      {
        $set: {
          paymentStatus: "paid",
          orderStatus: "confirmed",
          confirmedAt: order.confirmedAt || now,
        },
      },
      { returnDocument: "after", runValidators: true }
    );

    if (!updatedOrder) {
      throw createError(
        "PhonePe payment was captured, but the order could not be updated automatically. Manual reconciliation is required.",
        409
      );
    }

    await redeemCouponForOrder(updatedOrder._id);
    await emitCustomerNotification({
      recipientId: updatedOrder.user,
      type: "payment",
      title: "Payment successful",
      message: `Payment for order ${updatedOrder.orderNumber} was successful.`,
      relatedOrder: updatedOrder._id,
      actionUrl: `/orders/${updatedOrder._id}`,
      idempotencyKey: `payment.captured:${payment._id}`,
    });

    return {
      payment: formatPayment(payment),
      order: updatedOrder.toObject(),
      status: "captured",
    };
  }

  if (isAlreadyPaid(payment.status)) {
    if (gatewayOrder.state !== "COMPLETED") {
      throw createError(
        "PhonePe status conflicts with the locally verified payment. Manual reconciliation is required.",
        409
      );
    }

    return {
      payment: formatPayment(payment),
      order: order.toObject(),
      status: payment.status,
    };
  }

  if (gatewayOrder.state === "FAILED") {
    payment.status = "failed";
    payment.phonepeActive = false;
    payment.failedAt = new Date();
    payment.failureCode =
      gatewayOrder.errorCode || "PAYMENT_FAILED";
    payment.failureMessage =
      "PhonePe reported that the payment failed.";
    await payment.save();

    if (order.orderStatus === "pending_payment") {
      await Order.updateOne(
        {
          _id: order._id,
          paymentMethod: "phonepe",
          paymentStatus: { $in: ["pending", "failed"] },
          orderStatus: "pending_payment",
        },
        { $set: { paymentStatus: "failed" } }
      );
    }

    await emitCustomerNotification({
      recipientId: order.user,
      type: "payment",
      title: "Payment failed",
      message: `Payment for order ${order.orderNumber} failed. You can retry payment from the order.`,
      relatedOrder: order._id,
      actionUrl: `/orders/${order._id}`,
      idempotencyKey: `payment.failed:${payment._id}`,
    });

    return {
      payment: formatPayment(payment),
      order: await Order.findById(order._id).lean(),
      status: "failed",
    };
  }

  payment.status = "pending";
  payment.phonepeActive = true;
  await payment.save();
  if (
    order.orderStatus === "pending_payment" &&
    order.paymentStatus === "failed"
  ) {
    order.paymentStatus = "pending";
    await order.save();
  }
  return {
    payment: formatPayment(payment),
    order: order.toObject(),
    status: "pending",
  };
};

export const verifyPhonePePaymentStatus = async (
  userId,
  paymentId
) => {
  const validatedUserId = validateObjectId(userId, "customer ID");
  const validatedPaymentId = validateObjectId(paymentId, "payment ID");

  const payment = await Payment.findOne({
    _id: validatedPaymentId,
    user: validatedUserId,
    paymentProvider: "phonepe",
  });

  if (!payment) {
    throw createError("Payment not found.", 404);
  }

  const order = await Order.findOne({
    _id: payment.order,
    user: validatedUserId,
  });

  if (!order) {
    throw createError("Order not found.", 404);
  }

  if (
    payment.status === "captured" &&
    order.paymentStatus === "paid"
  ) {
    return {
      payment: formatPayment(payment),
      order: order.toObject(),
      status: "captured",
      alreadyVerified: true,
    };
  }

  let gatewayOrder;
  try {
    gatewayOrder = await getPhonePeClient().getOrderStatus(
      payment.phonepeMerchantOrderId,
      true
    );
  } catch (error) {
    console.error("PhonePe payment status lookup failed:", {
      code: error?.code || error?.response?.data?.code || null,
      statusCode: error?.statusCode || error?.response?.status || null,
    });
    throw createError(
      "Unable to verify payment status with PhonePe. Please retry.",
      502
    );
  }

  return {
    ...(await applyPhonePeOrderStatus(payment, order, gatewayOrder)),
    alreadyVerified: false,
  };
};
