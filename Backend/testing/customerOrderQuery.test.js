import test from "node:test";
import assert from "node:assert/strict";
import { buildCustomerOrderQuery } from "../utils/customerOrderQuery.js";

test("customer order query combines status, search, date range, and sorting", () => {
  const { filter, sort } = buildCustomerOrderQuery("customer-id", {
    status: "payment_failed",
    search: "Kanchi.*",
    from: "2026-03-01T00:00:00.000Z",
    to: "2026-04-01T00:00:00.000Z",
    sort: "price_high",
  });

  assert.deepEqual(filter.user, "customer-id");
  assert.equal(filter.paymentStatus, "failed");
  assert.equal(filter.$or.length, 3);
  assert.equal(filter.$or[0].orderNumber.source, "Kanchi\\.\\*");
  assert.equal(filter.createdAt.$gte.toISOString(), "2026-03-01T00:00:00.000Z");
  assert.equal(filter.createdAt.$lt.toISOString(), "2026-04-01T00:00:00.000Z");
  assert.deepEqual(sort, { totalAmount: -1, createdAt: -1, _id: -1 });
});

test("status filters include confirmed orders in the processing view", () => {
  const { filter } = buildCustomerOrderQuery("customer-id", { status: "processing" });
  assert.deepEqual(filter.orderStatus, { $in: ["confirmed", "processing"] });
});

test("order query rejects invalid filters and date bounds", () => {
  assert.throws(
    () => buildCustomerOrderQuery("customer-id", { status: "unknown" }),
    { statusCode: 400 },
  );
  assert.throws(
    () => buildCustomerOrderQuery("customer-id", { from: "not-a-date" }),
    { statusCode: 400 },
  );
  assert.throws(
    () => buildCustomerOrderQuery("customer-id", {
      from: "2026-04-01T00:00:00.000Z",
      to: "2026-04-01T00:00:00.000Z",
    }),
    { statusCode: 400 },
  );
});
