import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../config/DBconfig.js";
import Inventory from "../models/Inventory.js";
import Product from "../models/Product.js";
import ProductVariant from "../models/ProductVariant.js";

const apply = process.argv.includes("--apply");

const inventoryKey = ({ inventoryType, product, variant }) =>
  `${inventoryType}:${String(product)}:${variant ? String(variant) : ""}`;

const main = async () => {
  if (!process.env.MONGO_URL) {
    throw new Error("MONGO_URL is missing from the backend environment.");
  }

  await connectDB();

  try {
    const products = await Product.find({})
      .select("_id name sku")
      .lean();
    const productIds = products.map(({ _id }) => _id);
    const variants = productIds.length
      ? await ProductVariant.find({
          product: { $in: productIds },
          isActive: true,
        })
          .select("_id product")
          .lean()
      : [];
    const productsWithActiveVariants = new Set(
      variants.map(({ product }) => String(product))
    );
    const targets = [
      ...variants.map((variant) => ({
        inventoryType: "variant",
        product: variant.product,
        variant: variant._id,
      })),
      ...products
        .filter(({ _id }) => !productsWithActiveVariants.has(String(_id)))
        .map(({ _id }) => ({
          inventoryType: "product",
          product: _id,
          variant: null,
        })),
    ];

    const inventory = productIds.length
      ? await Inventory.find({ product: { $in: productIds } })
          .select("_id inventoryType product variant quantity reservedQuantity")
          .lean()
      : [];
    const inventoryByKey = new Map(
      inventory.map((item) => [inventoryKey(item), item])
    );
    const targetByKey = new Map(
      targets.map((target) => [inventoryKey(target), target])
    );
    const productById = new Map(
      products.map((product) => [String(product._id), product])
    );
    const unsafeReservations = targets
      .map((target) => inventoryByKey.get(inventoryKey(target)))
      .filter((item) => item && item.reservedQuantity > 10);

    if (unsafeReservations.length) {
      const details = unsafeReservations.map((item) => {
        const product = productById.get(String(item.product));
        return `${product?.sku || item.product} (${item.reservedQuantity} reserved)`;
      });
      throw new Error(
        `Cannot set stock to 10 while reservations exceed 10: ${details.join(", ")}. No stock was changed.`
      );
    }

    const existingTargets = targets.filter((target) =>
      inventoryByKey.has(inventoryKey(target))
    );
    const missingTargets = targets.filter(
      (target) => !inventoryByKey.has(inventoryKey(target))
    );

    console.log(
      JSON.stringify(
        {
          mode: apply ? "apply" : "dry-run",
          products: products.length,
          stockPools: targets.length,
          existingPools: existingTargets.length,
          missingPools: missingTargets.length,
          stockQuantity: 10,
        },
        null,
        2
      )
    );

    if (!apply || targets.length === 0) return;

    await Inventory.bulkWrite(
      targets.map((target) => ({
        updateOne: {
          filter: {
            inventoryType: target.inventoryType,
            product: target.product,
            variant: target.variant,
            reservedQuantity: { $lte: 10 },
          },
          update: {
            $set: { quantity: 10, lastRestockedAt: new Date() },
            $setOnInsert: {
              inventoryType: target.inventoryType,
              product: target.product,
              variant: target.variant,
              reservedQuantity: 0,
              lowStockThreshold: 10,
            },
          },
          upsert: true,
        },
      })),
      { runValidators: true }
    );

    const verifiedInventory = await Inventory.find({
      product: { $in: productIds },
    })
      .select("inventoryType product variant quantity reservedQuantity")
      .lean();
    const verifiedByKey = new Map(
      verifiedInventory.map((item) => [inventoryKey(item), item])
    );
    const failedTargets = [...targetByKey.keys()].filter((key) => {
      const item = verifiedByKey.get(key);
      return !item || item.quantity !== 10 || item.reservedQuantity > 10;
    });

    if (failedTargets.length) {
      throw new Error(
        `Stock verification failed for ${failedTargets.length} inventory pools.`
      );
    }

    console.log(`Verified stock quantity 10 for ${targets.length} inventory pools.`);
  } finally {
    await mongoose.disconnect();
  }
};

main().catch((error) => {
  console.error("Set product stock failed:", error.message);
  process.exitCode = 1;
});
