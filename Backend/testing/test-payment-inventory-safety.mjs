import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import CouponRedemption from "../models/CouponRedemption.js";
import Inventory from "../models/Inventory.js";
import Order from "../models/Order.js";
import Payment from "../models/Payment.js";
import {
  cancelCustomerOrder,
  reserveInventory,
} from "../service/orderService.js";

const USER_ID = "507f1f77bcf86cd799439011";
const ORDER_ID = "507f1f77bcf86cd799439012";
const INVENTORY_ID = "507f1f77bcf86cd799439015";

test("concurrent checkout reservations cannot exceed available inventory", async (t) => {
  let quantity = 1;
  let reservedQuantity = 0;
  t.mock.method(Inventory, "updateOne", async (_filter, update) => {
    const requested = update.$inc.reservedQuantity;
    if (quantity - reservedQuantity < requested) {
      return { modifiedCount: 0 };
    }
    reservedQuantity += requested;
    return { modifiedCount: 1 };
  });

  const requirements = [{ inventoryId: INVENTORY_ID, quantity: 1 }];
  const results = await Promise.allSettled([
    reserveInventory(requirements),
    reserveInventory(requirements),
  ]);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(results.filter((result) => result.status === "rejected").length, 1);
  assert.equal(reservedQuantity, 1);
  assert.equal(quantity - reservedQuantity, 0);
});

test("an unresolved PhonePe payment prevents cancellation and stock release", async (t) => {
  const order = {
    _id: ORDER_ID,
    user: USER_ID,
    paymentMethod: "phonepe",
    paymentStatus: "pending",
    orderStatus: "pending_payment",
  };
  let transitionAttempted = false;
  t.mock.method(Order, "findOne", async (filter) => {
    assert.deepEqual(filter, { _id: ORDER_ID, user: USER_ID });
    return order;
  });
  t.mock.method(Payment, "exists", async (filter) => {
    assert.equal(filter.order, ORDER_ID);
    assert.equal(filter.paymentProvider, "phonepe");
    return true;
  });
  t.mock.method(Order, "findOneAndUpdate", async () => {
    transitionAttempted = true;
    return null;
  });
  t.mock.method(Inventory, "updateOne", async () => {
    throw new Error("Inventory must not be touched.");
  });

  await assert.rejects(
    cancelCustomerOrder(USER_ID, ORDER_ID),
    { statusCode: 409 }
  );
  assert.equal(transitionAttempted, false);
});

test("concurrent duplicate cancellation releases the reserved stock only once", async (t) => {
  const order = {
    _id: ORDER_ID,
    user: USER_ID,
    paymentMethod: "cod",
    paymentStatus: "pending",
    orderStatus: "confirmed",
    items: [{ product: "507f1f77bcf86cd799439016", quantity: 1 }],
    orderNumber: "NIA-CANCEL-ONCE",
  };
  let storedOrderStatus = "confirmed";
  let reservedQuantity = 1;
  let releaseCount = 0;
  const previousReadyState = CouponRedemption.db.readyState;
  CouponRedemption.db.readyState = 1;
  t.after(() => {
    CouponRedemption.db.readyState = previousReadyState;
  });
  t.mock.method(mongoose, "startSession", async () => ({
    withTransaction: async (callback) => callback(),
    endSession: async () => {},
  }));
  t.mock.method(CouponRedemption, "findOneAndUpdate", async () => null);
  t.mock.method(Order, "findOne", async () => order);
  t.mock.method(Order, "findOneAndUpdate", async (filter, update) => {
    if (storedOrderStatus !== filter.orderStatus) return null;
    storedOrderStatus = update.$set.orderStatus;
    return {
      ...order,
      orderStatus: storedOrderStatus,
      toObject() {
        return { ...this };
      },
    };
  });
  t.mock.method(Inventory, "findOne", () => ({
    select() { return this; },
    lean: async () => ({ _id: INVENTORY_ID }),
  }));
  t.mock.method(Inventory, "updateOne", async (_filter, update) => {
    const release = -update.$inc.reservedQuantity;
    if (reservedQuantity < release) return { modifiedCount: 0 };
    reservedQuantity -= release;
    releaseCount += 1;
    return { modifiedCount: 1 };
  });
  t.mock.method(console, "error", () => {});

  const results = await Promise.allSettled([
    cancelCustomerOrder(USER_ID, ORDER_ID),
    cancelCustomerOrder(USER_ID, ORDER_ID),
  ]);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(results.filter((result) => result.status === "rejected").length, 1);
  assert.equal(releaseCount, 1);
  assert.equal(reservedQuantity, 0);
});
