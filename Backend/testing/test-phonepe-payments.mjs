import test from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { Env, StandardCheckoutClient } from "@phonepe-pg/pg-sdk-node";

import CouponRedemption from "../models/CouponRedemption.js";
import Inventory from "../models/Inventory.js";
import NotificationOutbox from "../models/NotificationOutbox.js";
import Order from "../models/Order.js";
import Payment from "../models/Payment.js";
import PhonePeWebhookEvent from "../models/PhonePeWebhookEvent.js";
import {
  applyPhonePeOrderStatus,
  createPhonePePaymentOrder,
} from "../service/phonepePaymentService.js";
import {
  processPhonePeWebhook,
} from "../service/phonepeWebhookService.js";
import {
  getPhonePeClient,
  getPhonePeConfigurationStatus,
} from "../service/phonepeClient.js";
import {
  reconcilePhonePeRefundStatus,
} from "../service/refundService.js";
import Refund from "../models/Refund.js";

const USER_ID = "507f1f77bcf86cd799439011";
const ORDER_ID = "507f1f77bcf86cd799439012";
const PAYMENT_ID = "507f1f77bcf86cd799439013";

const restoreEnvironment = (t, names) => {
  const allNames = new Set([
    ...names,
    "PHONEPE_BASE_URL",
    "PHONEPE_WEBHOOK_AUTH_TYPE",
    "PHONEPE_WEBHOOK_USERNAME",
    "PHONEPE_WEBHOOK_PASSWORD",
  ]);
  const previous = Object.fromEntries(
    [...allNames].map((name) => [name, process.env[name]])
  );
  t.after(() => {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
};

const configurePhonePe = () => {
  process.env.PHONEPE_CLIENT_ID = "client-test";
  process.env.PHONEPE_CLIENT_SECRET = "server-secret-test";
  process.env.PHONEPE_CLIENT_VERSION = "1";
  process.env.PHONEPE_ENV = "SANDBOX";
  process.env.PHONEPE_BASE_URL =
    "https://api-preprod.phonepe.com/apis/pg-sandbox";
  process.env.PHONEPE_WEBHOOK_AUTH_TYPE = "HMAC";
  process.env.PHONEPE_REDIRECT_URL =
    "https://shop.example.test/payment/phonepe/return";
  process.env.PHONEPE_WEBHOOK_CHECKSUM_KEY_ID = "webhook-key-test";
  process.env.PHONEPE_WEBHOOK_CHECKSUM_SECRET = "webhook-secret-test";
};

const phonePeWebhookHeaders = (rawBody) => ({
  checksumKeyId: process.env.PHONEPE_WEBHOOK_CHECKSUM_KEY_ID,
  checksumSignature: createHmac(
    "sha256",
    process.env.PHONEPE_WEBHOOK_CHECKSUM_SECRET
  )
    .update(rawBody)
    .digest("hex"),
});

const findOneQuery = (result) => ({
  select() {
    return this;
  },
  sort: async () => result,
  lean: async () => result,
});

test("PhonePe client binds Production credentials to the official Production host", (t) => {
  restoreEnvironment(t, [
    "PHONEPE_CLIENT_ID",
    "PHONEPE_CLIENT_SECRET",
    "PHONEPE_CLIENT_VERSION",
    "PHONEPE_ENV",
    "PHONEPE_BASE_URL",
  ]);
  configurePhonePe();

  process.env.PHONEPE_ENV = "PRODUCTION";
  process.env.PHONEPE_BASE_URL = "https://api.phonepe.com/apis/pg";
  let clientArguments;
  t.mock.method(StandardCheckoutClient, "getInstance", (...args) => {
    clientArguments = args;
    return {};
  });

  getPhonePeClient();
  assert.equal(clientArguments[0], "client-test");
  assert.equal(clientArguments[1], "server-secret-test");
  assert.equal(clientArguments[2], 1);
  assert.equal(clientArguments[3], Env.PRODUCTION);
  assert.equal(clientArguments[4], false);

  process.env.PHONEPE_BASE_URL = "https://unexpected.example";
  assert.throws(getPhonePeClient, { statusCode: 503 });
});

test("PhonePe setup accepts lowercase sandbox and reports missing fields without exposing credentials", (t) => {
  restoreEnvironment(t, [
    "PHONEPE_CLIENT_ID",
    "PHONEPE_CLIENT_SECRET",
    "PHONEPE_CLIENT_VERSION",
    "PHONEPE_ENV",
    "PHONEPE_BASE_URL",
    "PHONEPE_REDIRECT_URL",
    "PHONEPE_WEBHOOK_AUTH_TYPE",
    "PHONEPE_WEBHOOK_CHECKSUM_KEY_ID",
    "PHONEPE_WEBHOOK_CHECKSUM_SECRET",
  ]);
  configurePhonePe();

  process.env.PHONEPE_ENV = " sandbox ";
  const ready = getPhonePeConfigurationStatus();
  assert.equal(ready.ready, true);
  assert.equal(ready.environment, "SANDBOX");

  delete process.env.PHONEPE_WEBHOOK_CHECKSUM_SECRET;
  const incomplete = getPhonePeConfigurationStatus();
  assert.equal(incomplete.ready, false);
  assert.ok(
    incomplete.issues.includes(
      "PHONEPE_WEBHOOK_CHECKSUM_SECRET is missing."
    )
  );
  assert.equal(
    JSON.stringify(incomplete).includes(process.env.PHONEPE_CLIENT_SECRET),
    false
  );
});

test("PhonePe Production rejects a loopback redirect URL", (t) => {
  restoreEnvironment(t, [
    "PHONEPE_CLIENT_ID",
    "PHONEPE_CLIENT_SECRET",
    "PHONEPE_CLIENT_VERSION",
    "PHONEPE_ENV",
    "PHONEPE_BASE_URL",
    "PHONEPE_REDIRECT_URL",
    "PHONEPE_WEBHOOK_AUTH_TYPE",
    "PHONEPE_WEBHOOK_CHECKSUM_KEY_ID",
    "PHONEPE_WEBHOOK_CHECKSUM_SECRET",
  ]);
  configurePhonePe();
  process.env.PHONEPE_ENV = "PRODUCTION";
  process.env.PHONEPE_BASE_URL = "https://api.phonepe.com/apis/pg";
  process.env.PHONEPE_REDIRECT_URL =
    "https://localhost/payment/phonepe/return";

  const status = getPhonePeConfigurationStatus();
  assert.equal(status.gatewayReady, true);
  assert.equal(status.redirectReady, false);
  assert.ok(
    status.issues.includes(
      "PHONEPE_REDIRECT_URL must use a public host in PRODUCTION."
    )
  );
});

test("PhonePe redirect misconfiguration is reported before creating a payment attempt", async (t) => {
  restoreEnvironment(t, [
    "PHONEPE_CLIENT_ID",
    "PHONEPE_CLIENT_SECRET",
    "PHONEPE_CLIENT_VERSION",
    "PHONEPE_ENV",
    "PHONEPE_REDIRECT_URL",
  ]);
  configurePhonePe();
  delete process.env.PHONEPE_REDIRECT_URL;

  let paymentCreated = false;
  t.mock.method(StandardCheckoutClient, "getInstance", () => ({ pay: async () => ({}) }));
  t.mock.method(Payment, "findOne", (filter) =>
    filter.idempotencyKey
      ? { select: async () => null }
      : findOneQuery(null)
  );
  t.mock.method(Order, "findOne", async () => ({
    _id: ORDER_ID,
    paymentMethod: "phonepe",
    orderStatus: "pending_payment",
    paymentStatus: "pending",
    totalAmount: 1250,
  }));
  t.mock.method(Payment, "create", async () => {
    paymentCreated = true;
  });

  await assert.rejects(
    createPhonePePaymentOrder(USER_ID, ORDER_ID, "phonepe-missing-redirect"),
    (error) => {
      assert.equal(error.statusCode, 503);
      assert.match(error.message, /PHONEPE_REDIRECT_URL is missing/);
      return true;
    }
  );
  assert.equal(paymentCreated, false);
});

test("PhonePe checkout uses the saved order amount and keeps credentials server-side", async (t) => {
  restoreEnvironment(t, [
    "PHONEPE_CLIENT_ID",
    "PHONEPE_CLIENT_SECRET",
    "PHONEPE_CLIENT_VERSION",
    "PHONEPE_ENV",
    "PHONEPE_REDIRECT_URL",
    "PHONEPE_WEBHOOK_CHECKSUM_KEY_ID",
    "PHONEPE_WEBHOOK_CHECKSUM_SECRET",
  ]);
  configurePhonePe();

  let gatewayRequest;
  let savedPayment;
  const phonepe = {
    pay: async (request) => {
      gatewayRequest = request;
      return {
        orderId: "phonepe-order-1",
        state: "PENDING",
        redirectUrl: "https://checkout.phonepe.test/order-1",
        expireAt: Date.now() + 600_000,
      };
    },
  };
  t.mock.method(StandardCheckoutClient, "getInstance", () => phonepe);
  t.mock.method(Payment, "findOne", (filter) =>
    filter.idempotencyKey
      ? { select: async () => null }
      : findOneQuery(null)
  );
  t.mock.method(Order, "findOne", async () => ({
    _id: ORDER_ID,
    paymentMethod: "phonepe",
    orderStatus: "pending_payment",
    paymentStatus: "failed",
    totalAmount: 1250.5,
  }));
  t.mock.method(Payment, "create", async (data) => {
    savedPayment = {
      ...data,
      _id: PAYMENT_ID,
      save: async () => {},
    };
    return savedPayment;
  });

  const result = await createPhonePePaymentOrder(
    USER_ID,
    ORDER_ID,
    "phonepe-test-key-1"
  );

  assert.equal(gatewayRequest.amount, 125050);
  assert.match(
    gatewayRequest.paymentFlow.merchantUrls.redirectUrl,
    /paymentId=/
  );
  assert.equal(savedPayment.phonepeOrderId, "phonepe-order-1");
  assert.equal(savedPayment.status, "pending");
  assert.equal(
    result.checkout.redirectUrl,
    "https://checkout.phonepe.test/order-1"
  );
  assert.equal(JSON.stringify(result).includes("server-secret-test"), false);
});

test("PhonePe credential rejection returns a safe setup message and releases the failed payment attempt", async (t) => {
  restoreEnvironment(t, [
    "PHONEPE_CLIENT_ID",
    "PHONEPE_CLIENT_SECRET",
    "PHONEPE_CLIENT_VERSION",
    "PHONEPE_ENV",
    "PHONEPE_REDIRECT_URL",
  ]);
  configurePhonePe();

  let savedPayment;
  let orderPaymentStatus;
  let initializationLog;
  t.mock.method(StandardCheckoutClient, "getInstance", () => ({
    pay: async () => {
      throw Object.assign(new Error("Unauthorized"), {
        type: "UnauthorizedAccess",
        httpStatusCode: 401,
        code: "401",
      });
    },
  }));
  t.mock.method(Payment, "findOne", (filter) =>
    filter.idempotencyKey
      ? { select: async () => null }
      : findOneQuery(null)
  );
  t.mock.method(Order, "findOne", async () => ({
    _id: ORDER_ID,
    paymentMethod: "phonepe",
    orderStatus: "pending_payment",
    paymentStatus: "pending",
    totalAmount: 1250,
  }));
  t.mock.method(Payment, "create", async (data) => {
    savedPayment = {
      ...data,
      _id: PAYMENT_ID,
      save: async function () {},
    };
    return savedPayment;
  });
  t.mock.method(Order, "updateOne", async (_filter, update) => {
    orderPaymentStatus = update.$set.paymentStatus;
    return { modifiedCount: 1 };
  });
  t.mock.method(console, "error", (...args) => {
    initializationLog = args;
  });

  await assert.rejects(
    createPhonePePaymentOrder(
      USER_ID,
      ORDER_ID,
      "phonepe-credentials-rejected"
    ),
    (error) => {
      assert.equal(error.statusCode, 502);
      assert.match(error.message, /PHONEPE_CLIENT_ID/);
      assert.doesNotMatch(error.message, /server-secret-test/);
      return true;
    }
  );
  assert.equal(savedPayment.status, "failed");
  assert.equal(savedPayment.phonepeActive, false);
  assert.equal(orderPaymentStatus, "failed");
  assert.equal(initializationLog[0], "PhonePe payment initialization failed:");
  assert.deepEqual(initializationLog[1], {
    errorType: "UnauthorizedAccess",
    code: "401",
    statusCode: 401,
  });
  assert.equal(
    JSON.stringify(initializationLog).includes("server-secret-test"),
    false
  );
});

test("a provider-failed PhonePe attempt can be retried without releasing the order reservation", async (t) => {
  restoreEnvironment(t, [
    "PHONEPE_CLIENT_ID",
    "PHONEPE_CLIENT_SECRET",
    "PHONEPE_CLIENT_VERSION",
    "PHONEPE_ENV",
    "PHONEPE_REDIRECT_URL",
    "PHONEPE_WEBHOOK_CHECKSUM_KEY_ID",
    "PHONEPE_WEBHOOK_CHECKSUM_SECRET",
  ]);
  configurePhonePe();

  let createdPayment;
  let inventoryWrites = 0;
  const phonepe = {
    pay: async () => ({
      orderId: "phonepe-order-retry",
      state: "PENDING",
      redirectUrl: "https://checkout.phonepe.test/retry",
    }),
  };
  t.mock.method(StandardCheckoutClient, "getInstance", () => phonepe);
  t.mock.method(Payment, "findOne", (filter) =>
    filter.idempotencyKey
      ? { select: async () => null }
      : findOneQuery(null)
  );
  t.mock.method(Order, "findOne", async () => ({
    _id: ORDER_ID,
    paymentMethod: "phonepe",
    orderStatus: "pending_payment",
    paymentStatus: "failed",
    totalAmount: 1250,
  }));
  t.mock.method(Payment, "create", async (data) => {
    createdPayment = {
      ...data,
      _id: PAYMENT_ID,
      save: async () => {},
    };
    return createdPayment;
  });
  t.mock.method(Inventory, "updateOne", async () => {
    inventoryWrites += 1;
    return { modifiedCount: 1 };
  });

  const result = await createPhonePePaymentOrder(
    USER_ID,
    ORDER_ID,
    "phonepe-retry-after-failure"
  );
  assert.equal(result.payment.status, "pending");
  assert.equal(createdPayment.phonepeActive, true);
  assert.equal(createdPayment.order, ORDER_ID);
  assert.equal(inventoryWrites, 0);
});

test("a pending historical Razorpay order is switched to PhonePe when its customer retries", async (t) => {
  restoreEnvironment(t, [
    "PHONEPE_CLIENT_ID",
    "PHONEPE_CLIENT_SECRET",
    "PHONEPE_CLIENT_VERSION",
    "PHONEPE_ENV",
    "PHONEPE_REDIRECT_URL",
    "PHONEPE_WEBHOOK_CHECKSUM_KEY_ID",
    "PHONEPE_WEBHOOK_CHECKSUM_SECRET",
  ]);
  configurePhonePe();

  let updatedOrder;
  const phonepe = {
    pay: async () => ({
      orderId: "phonepe-order-legacy",
      state: "PENDING",
      redirectUrl: "https://checkout.phonepe.test/legacy",
    }),
  };
  t.mock.method(StandardCheckoutClient, "getInstance", () => phonepe);
  t.mock.method(Payment, "findOne", (filter) =>
    filter.idempotencyKey
      ? { select: async () => null }
      : findOneQuery(null)
  );
  t.mock.method(Order, "findOne", async () => ({
    _id: ORDER_ID,
    paymentMethod: "razorpay",
    orderStatus: "pending_payment",
    paymentStatus: "failed",
    totalAmount: 1250,
  }));
  t.mock.method(Order, "findOneAndUpdate", async (_filter, update) => {
    updatedOrder = {
      paymentMethod: update.$set.paymentMethod,
      paymentStatus: update.$set.paymentStatus,
    };
    return { _id: ORDER_ID, ...updatedOrder };
  });
  t.mock.method(Payment, "create", async (data) => ({
    ...data,
    _id: PAYMENT_ID,
    save: async () => {},
  }));

  const result = await createPhonePePaymentOrder(
    USER_ID,
    ORDER_ID,
    "phonepe-legacy-retry"
  );

  assert.deepEqual(updatedOrder, {
    paymentMethod: "phonepe",
    paymentStatus: "pending",
  });
  assert.equal(result.payment.paymentProvider, "phonepe");
});

test("a historical order with an active Razorpay payment cannot be charged again through PhonePe", async (t) => {
  restoreEnvironment(t, [
    "PHONEPE_CLIENT_ID",
    "PHONEPE_CLIENT_SECRET",
    "PHONEPE_CLIENT_VERSION",
    "PHONEPE_ENV",
    "PHONEPE_REDIRECT_URL",
    "PHONEPE_WEBHOOK_CHECKSUM_KEY_ID",
    "PHONEPE_WEBHOOK_CHECKSUM_SECRET",
  ]);
  configurePhonePe();

  let migrationAttempted = false;
  t.mock.method(Payment, "findOne", (filter) =>
    filter.idempotencyKey
      ? { select: async () => null }
      : findOneQuery({ status: "captured" })
  );
  t.mock.method(Order, "findOne", async () => ({
    _id: ORDER_ID,
    paymentMethod: "razorpay",
    orderStatus: "pending_payment",
    paymentStatus: "failed",
    totalAmount: 1250,
  }));
  t.mock.method(Order, "findOneAndUpdate", async () => {
    migrationAttempted = true;
    return null;
  });

  await assert.rejects(
    createPhonePePaymentOrder(
      USER_ID,
      ORDER_ID,
      "phonepe-legacy-captured"
    ),
    /active or completed legacy payment/
  );
  assert.equal(migrationAttempted, false);
});

test("PhonePe completed status verifies the transaction before confirming the order", async (t) => {
  const payment = {
    _id: PAYMENT_ID,
    order: ORDER_ID,
    paymentMethod: "phonepe",
    paymentProvider: "phonepe",
    amount: 1250,
    currency: "INR",
    status: "pending",
    phonepeMerchantOrderId: "nia_order_1",
    phonepeOrderId: "phonepe-order-1",
    metadata: {},
    save: async function () {},
  };
  const updatedOrder = {
    _id: ORDER_ID,
    user: USER_ID,
    orderNumber: "NIA-TEST",
    paymentStatus: "paid",
    orderStatus: "confirmed",
    toObject() {
      return {
        _id: this._id,
        paymentStatus: this.paymentStatus,
        orderStatus: this.orderStatus,
      };
    },
  };
  t.mock.method(Payment, "findOne", () => ({
    lean: async () => null,
  }));
  t.mock.method(Order, "findOneAndUpdate", async () => updatedOrder);
  t.mock.method(CouponRedemption, "updateOne", async () => ({
    modifiedCount: 1,
  }));
  t.mock.method(console, "error", () => {});

  const result = await applyPhonePeOrderStatus(
    payment,
    {
      _id: ORDER_ID,
      orderStatus: "pending_payment",
      paymentStatus: "pending",
      toObject: () => ({ _id: ORDER_ID }),
    },
    {
      merchantOrderId: "nia_order_1",
      orderId: "phonepe-order-1",
      amount: 125000,
      state: "COMPLETED",
      paymentDetails: [
        { state: "COMPLETED", transactionId: "txn-phonepe-1" },
      ],
    }
  );

  assert.equal(result.status, "captured");
  assert.equal(payment.status, "captured");
  assert.equal(payment.phonepeTransactionId, "txn-phonepe-1");
  assert.equal(result.order.paymentStatus, "paid");
});

test("a delayed successful status promotes a failed attempt and later failures cannot overwrite it", async (t) => {
  const payment = {
    _id: PAYMENT_ID,
    order: ORDER_ID,
    paymentMethod: "phonepe",
    paymentProvider: "phonepe",
    amount: 1250,
    status: "failed",
    phonepeMerchantOrderId: "nia_order_delayed",
    phonepeOrderId: "phonepe-order-delayed",
    metadata: {},
    save: async function () {},
  };
  const updatedOrder = {
    _id: ORDER_ID,
    user: USER_ID,
    orderNumber: "NIA-DELAYED",
    paymentStatus: "paid",
    orderStatus: "confirmed",
    toObject() {
      return { _id: this._id, paymentStatus: this.paymentStatus };
    },
  };
  t.mock.method(Payment, "findOne", () => ({ lean: async () => null }));
  t.mock.method(Order, "findOneAndUpdate", async () => updatedOrder);
  t.mock.method(CouponRedemption, "updateOne", async () => ({
    modifiedCount: 1,
  }));
  t.mock.method(console, "error", () => {});

  const completed = await applyPhonePeOrderStatus(
    payment,
    {
      _id: ORDER_ID,
      orderStatus: "pending_payment",
      paymentStatus: "failed",
      toObject: () => ({ _id: ORDER_ID }),
    },
    {
      merchantOrderId: "nia_order_delayed",
      orderId: "phonepe-order-delayed",
      amount: 125000,
      state: "COMPLETED",
      paymentDetails: [
        { state: "COMPLETED", transactionId: "txn-delayed-success" },
      ],
    }
  );
  assert.equal(completed.status, "captured");
  assert.equal(payment.status, "captured");

  await assert.rejects(
    applyPhonePeOrderStatus(payment, { _id: ORDER_ID }, {
      merchantOrderId: "nia_order_delayed",
      orderId: "phonepe-order-delayed",
      amount: 125000,
      state: "FAILED",
    }),
    { statusCode: 409 }
  );
  assert.equal(payment.status, "captured");
});

test("PhonePe pending status remains pending and does not mark the order paid", async () => {
  const saved = [];
  const payment = {
    _id: PAYMENT_ID,
    order: ORDER_ID,
    paymentMethod: "phonepe",
    paymentProvider: "phonepe",
    amount: 1250,
    currency: "INR",
    status: "pending",
    phonepeMerchantOrderId: "nia_order_1",
    phonepeOrderId: "phonepe-order-1",
    metadata: {},
    save: async function () {
      saved.push(this.status);
    },
  };
  const order = {
    _id: ORDER_ID,
    orderStatus: "pending_payment",
    paymentStatus: "pending",
    toObject: () => ({ _id: ORDER_ID, paymentStatus: "pending" }),
  };

  const result = await applyPhonePeOrderStatus(payment, order, {
    merchantOrderId: "nia_order_1",
    orderId: "phonepe-order-1",
    amount: 125000,
    state: "PENDING",
  });

  assert.equal(result.status, "pending");
  assert.deepEqual(saved, ["pending"]);
  assert.equal(payment.phonepeActive, true);
  assert.equal(order.paymentStatus, "pending");
});

test("PhonePe failed status marks the payment and pending order failed", async (t) => {
  const payment = {
    _id: PAYMENT_ID,
    order: ORDER_ID,
    user: USER_ID,
    amount: 1250,
    status: "pending",
    phonepeMerchantOrderId: "nia_order_1",
    phonepeOrderId: "phonepe-order-1",
    save: async function () {},
  };
  const order = {
    _id: ORDER_ID,
    user: USER_ID,
    orderNumber: "NIA-TEST",
    orderStatus: "pending_payment",
    paymentStatus: "pending",
  };
  const previousReadyState = NotificationOutbox.db.readyState;
  NotificationOutbox.db.readyState = 1;
  t.after(() => {
    NotificationOutbox.db.readyState = previousReadyState;
  });

  let orderPaymentUpdate;
  let outboxUpserts = 0;
  t.mock.method(Order, "updateOne", async (_filter, update) => {
    orderPaymentUpdate = update.$set.paymentStatus;
    return { modifiedCount: 1 };
  });
  t.mock.method(Order, "findById", () => ({
    lean: async () => ({ ...order, paymentStatus: "failed" }),
  }));
  t.mock.method(NotificationOutbox, "findOneAndUpdate", (_filter, update) => {
    if (update.$setOnInsert) {
      outboxUpserts += 1;
      return Promise.resolve({ _id: "outbox-event" });
    }
    return {
      lean: async () => null,
    };
  });
  t.mock.method(NotificationOutbox, "findById", () => ({
    select() {
      return this;
    },
    lean: async () => null,
  }));

  const result = await applyPhonePeOrderStatus(payment, order, {
    merchantOrderId: "nia_order_1",
    orderId: "phonepe-order-1",
    amount: 125000,
    state: "FAILED",
    errorCode: "PAYMENT_FAILED",
  });

  assert.equal(payment.status, "failed");
  assert.equal(payment.phonepeActive, false);
  assert.equal(orderPaymentUpdate, "failed");
  assert.equal(result.status, "failed");
  assert.equal(outboxUpserts, 1);
});

test("PhonePe status amount mismatch is rejected before changing payment state", async () => {
  let saved = false;
  const payment = {
    _id: PAYMENT_ID,
    amount: 1250,
    status: "pending",
    phonepeMerchantOrderId: "nia_order_1",
    save: async () => {
      saved = true;
    },
  };

  await assert.rejects(
    applyPhonePeOrderStatus(payment, { _id: ORDER_ID }, {
      merchantOrderId: "nia_order_1",
      amount: 125001,
      state: "PENDING",
    }),
    { statusCode: 409 }
  );
  assert.equal(saved, false);
});

test("PhonePe HMAC webhook rejects an invalid signature or key ID", async (t) => {
  restoreEnvironment(t, [
    "PHONEPE_CLIENT_ID",
    "PHONEPE_CLIENT_SECRET",
    "PHONEPE_CLIENT_VERSION",
    "PHONEPE_ENV",
    "PHONEPE_REDIRECT_URL",
    "PHONEPE_WEBHOOK_CHECKSUM_KEY_ID",
    "PHONEPE_WEBHOOK_CHECKSUM_SECRET",
  ]);
  configurePhonePe();
  const rawBody = Buffer.from(
    '{"event":"checkout.order.completed","payload":{}}'
  );

  await assert.rejects(
    processPhonePeWebhook({
      rawBody,
      checksumKeyId: "another-webhook-key",
      checksumSignature: "0".repeat(64),
    }),
    { statusCode: 401 }
  );
  await assert.rejects(
    processPhonePeWebhook({
      rawBody,
      checksumKeyId: process.env.PHONEPE_WEBHOOK_CHECKSUM_KEY_ID,
      checksumSignature: "0".repeat(64),
    }),
    { statusCode: 401 }
  );
});

test("PhonePe SHA webhook auth validates PhonePe's documented authorization hash", async (t) => {
  restoreEnvironment(t, [
    "PHONEPE_WEBHOOK_AUTH_TYPE",
    "PHONEPE_WEBHOOK_USERNAME",
    "PHONEPE_WEBHOOK_PASSWORD",
  ]);
  configurePhonePe();
  process.env.PHONEPE_WEBHOOK_AUTH_TYPE = "SHA";
  process.env.PHONEPE_WEBHOOK_USERNAME = "merchant-webhook";
  process.env.PHONEPE_WEBHOOK_PASSWORD = "webhook-password";

  const event = {
    status: "processing",
    save: async function () {},
  };
  t.mock.method(PhonePeWebhookEvent, "create", async () => event);
  const rawBody = Buffer.from(
    '{"event":"payment.dispute.won","payload":{"disputeId":"dispute-2"}}'
  );
  const authorization = createHash("sha256")
    .update("merchant-webhook:webhook-password")
    .digest("hex");

  const result = await processPhonePeWebhook({
    rawBody,
    authorization,
  });

  assert.equal(result.eventType, "payment.dispute.won");
  assert.equal(event.status, "processed");
});

test("PhonePe webhook rejects malformed JSON after authenticating the raw body", async (t) => {
  restoreEnvironment(t, [
    "PHONEPE_WEBHOOK_CHECKSUM_KEY_ID",
    "PHONEPE_WEBHOOK_CHECKSUM_SECRET",
  ]);
  configurePhonePe();
  const rawBody = Buffer.from("{not-json");

  await assert.rejects(
    processPhonePeWebhook({
      rawBody,
      ...phonePeWebhookHeaders(rawBody),
    }),
    { statusCode: 400 }
  );
});

test("PhonePe unrelated signed events are logged without changing payment records", async (t) => {
  restoreEnvironment(t, [
    "PHONEPE_CLIENT_ID",
    "PHONEPE_CLIENT_SECRET",
    "PHONEPE_CLIENT_VERSION",
    "PHONEPE_ENV",
    "PHONEPE_REDIRECT_URL",
    "PHONEPE_WEBHOOK_CHECKSUM_KEY_ID",
    "PHONEPE_WEBHOOK_CHECKSUM_SECRET",
  ]);
  configurePhonePe();

  const event = {
    status: "processing",
    save: async function () {},
  };
  t.mock.method(PhonePeWebhookEvent, "create", async () => event);
  const rawBody = Buffer.from(
    '{"event":"payment.dispute.won","payload":{"disputeId":"dispute-1"}}'
  );

  const result = await processPhonePeWebhook({
    rawBody,
    ...phonePeWebhookHeaders(rawBody),
  });

  assert.equal(result.eventType, "payment.dispute.won");
  assert.equal(event.status, "processed");
});

test("PhonePe duplicate webhook event is acknowledged without reprocessing", async (t) => {
  restoreEnvironment(t, [
    "PHONEPE_CLIENT_ID",
    "PHONEPE_CLIENT_SECRET",
    "PHONEPE_CLIENT_VERSION",
    "PHONEPE_ENV",
    "PHONEPE_REDIRECT_URL",
    "PHONEPE_WEBHOOK_CHECKSUM_KEY_ID",
    "PHONEPE_WEBHOOK_CHECKSUM_SECRET",
  ]);
  configurePhonePe();
  t.mock.method(PhonePeWebhookEvent, "create", async () => {
    throw Object.assign(new Error("duplicate event"), { code: 11000 });
  });
  t.mock.method(PhonePeWebhookEvent, "findOne", async () => ({
    status: "processed",
  }));

  const rawBody = Buffer.from(
    '{"event":"checkout.order.completed","payload":{"merchantOrderId":"nia_order_1","amount":125000}}'
  );
  const result = await processPhonePeWebhook({
    rawBody,
    ...phonePeWebhookHeaders(rawBody),
  });

  assert.equal(result.duplicate, true);
});

test("PhonePe webhook amount mismatch is logged as failed and not reconciled", async (t) => {
  restoreEnvironment(t, [
    "PHONEPE_CLIENT_ID",
    "PHONEPE_CLIENT_SECRET",
    "PHONEPE_CLIENT_VERSION",
    "PHONEPE_ENV",
    "PHONEPE_REDIRECT_URL",
    "PHONEPE_WEBHOOK_CHECKSUM_KEY_ID",
    "PHONEPE_WEBHOOK_CHECKSUM_SECRET",
  ]);
  configurePhonePe();

  const event = {
    status: "processing",
    save: async function () {},
  };
  t.mock.method(PhonePeWebhookEvent, "create", async () => event);
  t.mock.method(Payment, "findOne", async () => ({
    amount: 1250,
  }));

  const rawBody = Buffer.from(
    '{"event":"checkout.order.completed","payload":{"merchantOrderId":"nia_order_1","amount":124999}}'
  );
  await assert.rejects(
    processPhonePeWebhook({
      rawBody,
      ...phonePeWebhookHeaders(rawBody),
    }),
    { statusCode: 409 }
  );
  assert.equal(event.status, "failed");
});

test("PhonePe refund pending status preserves the processing record and validates references", async (t) => {
  const refund = {
    _id: "507f1f77bcf86cd799439014",
    payment: PAYMENT_ID,
    amount: 10,
    status: "processing",
    phonepeMerchantRefundId: "NIA-REF-TEST",
    metadata: {},
    toObject: () => ({ status: "processing" }),
  };
  const payment = {
    paymentProvider: "phonepe",
    phonepeMerchantOrderId: "nia_order_1",
  };
  t.mock.method(Refund, "findById", async () => refund);
  t.mock.method(Payment, "findById", () => ({
    lean: async () => payment,
  }));
  t.mock.method(Refund, "findOneAndUpdate", async () => ({
    ...refund,
    toObject: () => ({ status: "processing" }),
  }));

  const result = await reconcilePhonePeRefundStatus(
    refund._id,
    {
      merchantRefundId: "NIA-REF-TEST",
      originalMerchantOrderId: "nia_order_1",
      amount: 1000,
      state: "PENDING",
    }
  );

  assert.equal(result.status, "processing");
  await assert.rejects(
    reconcilePhonePeRefundStatus(refund._id, {
      merchantRefundId: "NIA-REF-TEST",
      originalMerchantOrderId: "nia_order_1",
      amount: 1001,
      state: "PENDING",
    }),
    { statusCode: 409 }
  );
});

test("PhonePe refund webhook reconciles the server-verified refund status", async (t) => {
  restoreEnvironment(t, [
    "PHONEPE_CLIENT_ID",
    "PHONEPE_CLIENT_SECRET",
    "PHONEPE_CLIENT_VERSION",
    "PHONEPE_ENV",
    "PHONEPE_REDIRECT_URL",
    "PHONEPE_WEBHOOK_CHECKSUM_KEY_ID",
    "PHONEPE_WEBHOOK_CHECKSUM_SECRET",
  ]);
  configurePhonePe();

  const refund = {
    _id: "507f1f77bcf86cd799439014",
    payment: PAYMENT_ID,
    amount: 10,
    status: "processing",
    phonepeMerchantRefundId: "NIA-REF-TEST",
    metadata: {},
    toObject() {
      return { _id: this._id, status: this.status };
    },
  };
  const payment = {
    paymentProvider: "phonepe",
    phonepeMerchantOrderId: "nia_order_1",
  };
  const event = {
    status: "processing",
    save: async function () {},
  };
  let refundStatusRequested;
  t.mock.method(Refund, "findOne", async () => refund);
  t.mock.method(Refund, "findById", async () => refund);
  t.mock.method(Refund, "findOneAndUpdate", async (_filter, update) => ({
    ...refund,
    metadata: update.$set.metadata,
    toObject: () => ({ _id: refund._id, status: "processing" }),
  }));
  t.mock.method(Payment, "findById", () => ({
    lean: async () => payment,
  }));
  t.mock.method(StandardCheckoutClient, "getInstance", () => ({
    getRefundStatus: async (merchantRefundId) => {
      refundStatusRequested = merchantRefundId;
      return {
        merchantRefundId,
        originalMerchantOrderId: "nia_order_1",
        amount: 1000,
        state: "PENDING",
      };
    },
  }));
  t.mock.method(PhonePeWebhookEvent, "create", async () => event);

  const rawBody = Buffer.from(
    '{"event":"pg.refund.completed","payload":{"merchantRefundId":"NIA-REF-TEST","originalMerchantOrderId":"nia_order_1","amount":1000}}'
  );
  const result = await processPhonePeWebhook({
    rawBody,
    ...phonePeWebhookHeaders(rawBody),
  });

  assert.equal(refundStatusRequested, "NIA-REF-TEST");
  assert.equal(result.eventType, "pg.refund.completed");
  assert.equal(event.status, "processed");
});
