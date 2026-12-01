import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../config/DBconfig.js";
import CustomOrder from "../models/CustomOrder.js";
import CreditNote from "../models/CreditNote.js";
import ExchangeRequest from "../models/ExchangeRequest.js";
import Invoice from "../models/Invoice.js";
import Order from "../models/Order.js";
import Payment from "../models/Payment.js";
import PhonePeWebhookEvent from "../models/PhonePeWebhookEvent.js";
import Refund from "../models/Refund.js";
import ReturnExchangeReservation from "../models/ReturnExchangeReservation.js";
import ReturnRequest from "../models/ReturnRequest.js";
import Shipping from "../models/Shipping.js";
import ShippingLabel from "../models/ShippingLabel.js";

const apply = process.argv.includes("--apply");
const confirmWipe = process.argv.includes(
  "--confirm-prod-commerce-data-wipe"
);
const confirmedDatabase = process.argv
  .find((argument) => argument.startsWith("--confirm-db="))
  ?.slice("--confirm-db=".length);
const confirmedHost = process.argv
  .find((argument) => argument.startsWith("--confirm-host="))
  ?.slice("--confirm-host=".length);
const targets = [
  { collection: Order.collection.name, model: Order },
  { collection: Payment.collection.name, model: Payment },
  {
    collection: PhonePeWebhookEvent.collection.name,
    model: PhonePeWebhookEvent,
  },
  { collection: CustomOrder.collection.name, model: CustomOrder },
  { collection: ReturnRequest.collection.name, model: ReturnRequest },
  { collection: ExchangeRequest.collection.name, model: ExchangeRequest },
  { collection: Refund.collection.name, model: Refund },
  { collection: Invoice.collection.name, model: Invoice },
  { collection: CreditNote.collection.name, model: CreditNote },
  { collection: Shipping.collection.name, model: Shipping },
  { collection: ShippingLabel.collection.name, model: ShippingLabel },
  {
    collection: ReturnExchangeReservation.collection.name,
    model: ReturnExchangeReservation,
  },
];

const main = async () => {
  await connectDB();

  try {
    const target = {
      database: mongoose.connection.name,
      host: mongoose.connection.host,
    };
    const counts = await Promise.all(
      targets.map(async ({ collection, model }) => ({
        collection,
        documents: await model.countDocuments(),
      }))
    );

    console.log(
      JSON.stringify(
        {
          mode: apply ? "apply" : "dry-run",
          target,
          counts,
          preserved: [
            "coupon usage and redemption records",
            "customer support tickets",
            "order-related notifications and logs",
            "product reviews",
            "sequence records",
            "user and product records",
          ],
        },
        null,
        2
      )
    );

    if (!apply) return;

    if (!confirmWipe) {
      throw new Error(
        "Refusing to delete data without --confirm-prod-commerce-data-wipe."
      );
    }
    if (!confirmedDatabase || confirmedDatabase !== target.database) {
      throw new Error(
        `Database confirmation must exactly match the connected database (${target.database}).`
      );
    }
    if (!confirmedHost || confirmedHost !== target.host) {
      throw new Error(
        `Host confirmation must exactly match the connected host (${target.host}).`
      );
    }

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        for (const { model } of targets) {
          await model.deleteMany({}, { session });
        }
      });
    } finally {
      await session.endSession();
    }

    const remaining = await Promise.all(
      targets.map(async ({ collection, model }) => ({
        collection,
        documents: await model.countDocuments(),
      }))
    );
    console.log(JSON.stringify({ mode: "complete", remaining }, null, 2));
    if (remaining.some(({ documents }) => documents !== 0)) {
      throw new Error(
        "Purge transaction completed but one or more targeted collections are not empty."
      );
    }
  } finally {
    await mongoose.disconnect();
  }
};

main().catch((error) => {
  console.error("Commerce-history purge failed:", error);
  process.exitCode = 1;
});
