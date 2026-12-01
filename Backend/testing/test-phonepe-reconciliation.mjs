import test from "node:test";
import assert from "node:assert/strict";

import {
  reconcilePhonePePayments,
} from "../service/phonepeReconciliationService.js";

const PAYMENT_ID = "507f1f77bcf86cd799439013";
const ORDER_ID = "507f1f77bcf86cd799439012";
const NOW = new Date("2026-11-30T06:00:00.000Z");

const buildModels = ({ candidates, payment, order }) => {
  const logs = [];
  const lockUpdates = [];
  let lockAvailable = true;
  const PaymentModel = {
    find(filter) {
      assert.equal(filter.paymentProvider, "phonepe");
      assert.deepEqual(filter.status.$in, ["created", "pending", "authorized"]);
      assert.equal(filter.phonepeActive, true);
      return {
        sort() { return this; },
        limit() { return this; },
        lean: async () => candidates,
      };
    },
    findOneAndUpdate() {
      return {
        lean: async () => lockAvailable
          ? { ...payment, reconciliationLockToken: "claimed" }
          : null,
      };
    },
    findById: async () => payment,
    updateOne: async (filter, update) => {
      lockUpdates.push({ filter, update });
      return { modifiedCount: 1 };
    },
    setLockAvailable(value) {
      lockAvailable = value;
    },
  };
  const OrderModel = { findById: async () => order };
  const LogModel = {
    create: async (entry) => {
      logs.push(entry);
      return entry;
    },
  };
  return { PaymentModel, OrderModel, LogModel, logs, lockUpdates };
};

const pendingPayment = () => ({
  _id: PAYMENT_ID,
  order: ORDER_ID,
  paymentProvider: "phonepe",
  phonepeActive: true,
  phonepeMerchantOrderId: "merchant-order",
  status: "pending",
  createdAt: new Date(NOW.getTime() - 60 * 60 * 1000),
  metadata: { expiresAt: new Date(NOW.getTime() - 30 * 60 * 1000) },
  save: async function () {},
});

test("expired local checkout with PhonePe PENDING stays pending and retains the stock reservation", async () => {
  const payment = pendingPayment();
  const order = { _id: ORDER_ID, orderStatus: "pending_payment", paymentStatus: "pending" };
  const candidates = [{ ...payment }];
  const models = buildModels({ candidates, payment, order });
  let statusCalls = 0;
  const result = await reconcilePhonePePayments({
    now: NOW,
    PaymentModel: models.PaymentModel,
    OrderModel: models.OrderModel,
    LogModel: models.LogModel,
    client: {
      getOrderStatus: async () => {
        statusCalls += 1;
        return {
          merchantOrderId: "merchant-order",
          amount: 125000,
          state: "PENDING",
        };
      },
    },
    applyStatus: async (currentPayment, _order, status) => {
      assert.equal(status.state, "PENDING");
      currentPayment.status = "pending";
      await currentPayment.save();
      return { status: "pending" };
    },
  });

  assert.equal(statusCalls, 1);
  assert.equal(result.pending, 1);
  assert.equal(payment.status, "pending");
  assert.equal(order.paymentStatus, "pending");
  assert.equal(models.logs[0].outcome, "pending");
  assert.equal(models.lockUpdates.length, 1);
});

test("delayed successful provider status is reconciled as captured", async () => {
  const payment = pendingPayment();
  const models = buildModels({
    candidates: [{ ...payment }],
    payment,
    order: { _id: ORDER_ID, orderStatus: "pending_payment", paymentStatus: "pending" },
  });
  const result = await reconcilePhonePePayments({
    now: NOW,
    PaymentModel: models.PaymentModel,
    OrderModel: models.OrderModel,
    LogModel: models.LogModel,
    client: {
      getOrderStatus: async () => ({
        merchantOrderId: "merchant-order",
        amount: 125000,
        state: "COMPLETED",
      }),
    },
    applyStatus: async (currentPayment) => {
      currentPayment.status = "captured";
      currentPayment.phonepeActive = false;
      return { status: "captured" };
    },
  });

  assert.equal(result.captured, 1);
  assert.equal(payment.status, "captured");
  assert.equal(models.logs[0].providerState, "COMPLETED");
});

test("provider-confirmed failure is recorded while pending and unknown states do not get inferred as failure", async () => {
  const payment = pendingPayment();
  const models = buildModels({
    candidates: [{ ...payment }],
    payment,
    order: { _id: ORDER_ID, orderStatus: "pending_payment", paymentStatus: "pending" },
  });
  const failedResult = await reconcilePhonePePayments({
    now: NOW,
    PaymentModel: models.PaymentModel,
    OrderModel: models.OrderModel,
    LogModel: models.LogModel,
    client: {
      getOrderStatus: async () => ({
        merchantOrderId: "merchant-order",
        amount: 125000,
        state: "FAILED",
      }),
    },
    applyStatus: async (currentPayment) => {
      currentPayment.status = "failed";
      currentPayment.phonepeActive = false;
      return { status: "failed" };
    },
  });
  assert.equal(failedResult.failed, 1);
  assert.equal(models.logs[0].outcome, "failed");

  const unknownPayment = pendingPayment();
  const unknownModels = buildModels({
    candidates: [{ ...unknownPayment }],
    payment: unknownPayment,
    order: { _id: ORDER_ID, orderStatus: "pending_payment", paymentStatus: "pending" },
  });
  const unknownResult = await reconcilePhonePePayments({
    now: NOW,
    PaymentModel: unknownModels.PaymentModel,
    OrderModel: unknownModels.OrderModel,
    LogModel: unknownModels.LogModel,
    client: {
      getOrderStatus: async () => ({
        merchantOrderId: "merchant-order",
        amount: 125000,
        state: "UNKNOWN",
      }),
    },
    applyStatus: async () => {
      throw Object.assign(new Error("Unsupported provider state."), {
        statusCode: 409,
      });
    },
  });
  assert.equal(unknownResult.errors, 1);
  assert.equal(unknownPayment.status, "pending");
  assert.equal(unknownModels.logs[0].outcome, "error");
});

test("reconciliation skips a payment held by another worker", async () => {
  const payment = pendingPayment();
  const models = buildModels({
    candidates: [{ ...payment }],
    payment,
    order: { _id: ORDER_ID },
  });
  models.PaymentModel.setLockAvailable(false);
  let statusCalls = 0;
  const result = await reconcilePhonePePayments({
    now: NOW,
    PaymentModel: models.PaymentModel,
    OrderModel: models.OrderModel,
    LogModel: models.LogModel,
    client: { getOrderStatus: async () => { statusCalls += 1; } },
    applyStatus: async () => ({ status: "pending" }),
  });

  assert.equal(result.skipped, 1);
  assert.equal(statusCalls, 0);
  assert.equal(models.logs[0].outcome, "skipped");
});
