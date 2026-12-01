import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../config/DBconfig.js";
import Inventory from "../models/Inventory.js";
import Product from "../models/Product.js";
import { sareeCatalogueProducts } from "../seed/sareeCatalogue.js";

const apply = process.argv.includes("--apply");
const confirmed = process.argv.includes("--confirm-seed-stock-reset");

if (apply && !confirmed) {
  throw new Error(
    "Refusing to update stock without --confirm-seed-stock-reset."
  );
}

const main = async () => {
  await connectDB();

  try {
    const catalogueSkus = sareeCatalogueProducts.map(({ sku }) => sku);
    const products = await Product.find({ sku: { $in: catalogueSkus } })
      .select("_id sku name")
      .lean();
    const productById = new Map(
      products.map((product) => [String(product._id), product])
    );
    const filter = {
      inventoryType: "product",
      product: { $in: products.map(({ _id }) => _id) },
      quantity: 10,
      reservedQuantity: 0,
      lowStockThreshold: 10,
      lastRestockedAt: null,
      updatedBy: null,
      $expr: { $eq: ["$createdAt", "$updatedAt"] },
    };
    const candidates = await Inventory.find(filter)
      .select(
        "_id product quantity reservedQuantity lowStockThreshold lastRestockedAt updatedBy createdAt updatedAt"
      )
      .lean();

    console.log(
      JSON.stringify(
        {
          mode: apply ? "apply" : "dry-run",
          candidateCount: candidates.length,
          candidates: candidates.map((inventory) => {
            const product = productById.get(String(inventory.product));
            return {
              inventoryId: String(inventory._id),
              productSku: product?.sku ?? null,
              productName: product?.name ?? null,
              quantity: inventory.quantity,
            };
          }),
        },
        null,
        2
      )
    );

    if (apply && candidates.length > 0) {
      const result = await Inventory.updateMany(
        { ...filter, _id: { $in: candidates.map(({ _id }) => _id) } },
        { $set: { quantity: 0 } }
      );
      console.log(
        `Set ${result.modifiedCount ?? result.nModified ?? 0} seed-created inventory quantities to zero.`
      );
    }
  } finally {
    await mongoose.disconnect();
  }
};

main().catch((error) => {
  console.error("Seed inventory cleanup failed:", error);
  process.exitCode = 1;
});
