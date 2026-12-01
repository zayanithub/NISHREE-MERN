import assert from "node:assert/strict";
import test from "node:test";
import Inventory from "../models/Inventory.js";
import Product from "../models/Product.js";
import {
  createInventory,
  listInventory,
} from "../service/inventoryService.js";

test("admin-created inventory defaults to zero when quantity is omitted", async (t) => {
  const productId = "507f1f77bcf86cd799439011";
  const adminId = "507f1f77bcf86cd799439012";
  let createdData;

  t.mock.method(Product, "findById", () => ({
    select: async () => ({ _id: productId, name: "Test product" }),
  }));
  t.mock.method(Inventory, "create", async (data) => {
    createdData = data;
    return {
      ...data,
      populate: async () => {},
      toObject: () => ({ ...data }),
    };
  });

  const result = await createInventory(
    { inventoryType: "product", product: productId },
    adminId
  );

  assert.equal(createdData.quantity, 0);
  assert.equal(createdData.lastRestockedAt, null);
  assert.equal(result.quantity, 0);
  assert.equal(result.availableQuantity, 0);
});

test("inventory lists only include records linked to existing products", async (t) => {
  const productId = "507f1f77bcf86cd799439011";
  let listFilter;
  let countFilter;
  const query = {
    populate() {
      return this;
    },
    sort() {
      return this;
    },
    skip() {
      return this;
    },
    limit() {
      return this;
    },
    lean: async () => [],
  };

  t.mock.method(Product, "distinct", async () => [productId]);
  t.mock.method(Inventory, "find", (filter) => {
    listFilter = filter;
    return query;
  });
  t.mock.method(Inventory, "countDocuments", async (filter) => {
    countFilter = filter;
    return 0;
  });

  const result = await listInventory({
    page: 1,
    limit: 100,
    inventoryType: "product",
  });

  assert.deepEqual(listFilter.product.$in, [productId]);
  assert.deepEqual(countFilter.product.$in, [productId]);
  assert.equal(result.pagination.total, 0);
});

test("low-stock filtering uses each inventory record's configured threshold", async (t) => {
  const productId = "507f1f77bcf86cd799439011";
  let listFilter;
  const query = {
    populate() {
      return this;
    },
    sort() {
      return this;
    },
    skip() {
      return this;
    },
    limit() {
      return this;
    },
    lean: async () => [],
  };

  t.mock.method(Product, "distinct", async () => [productId]);
  t.mock.method(Inventory, "find", (filter) => {
    listFilter = filter;
    return query;
  });
  t.mock.method(Inventory, "countDocuments", async () => 0);

  await listInventory({
    page: 1,
    limit: 20,
    lowStockOnly: true,
  });

  assert.deepEqual(listFilter.$expr, {
    $lt: [
      {
        $subtract: ["$quantity", "$reservedQuantity"],
      },
      "$lowStockThreshold",
    ],
  });
});
