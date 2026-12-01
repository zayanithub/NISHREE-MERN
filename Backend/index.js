import "dotenv/config";
import app from "./app.js";
import connectDB from "./config/DBconfig.js";
import {
  startNotificationDeliveryWorker,
  stopNotificationDeliveryWorker,
} from "./service/notificationDeliveryService.js";
import {
  startNotificationOutboxWorker,
  stopNotificationOutboxWorker,
} from "./service/notificationService.js";
import {
  startPhonePeReconciliationWorker,
} from "./service/phonepeReconciliationService.js";
import { getPhonePeConfigurationStatus } from "./service/phonepeClient.js";
import { isTransactionalEmailConfigured } from "./service/emailService.js";
import { validateRuntimeConfig } from "./config/runtimeConfig.js";
import mongoose from "mongoose";

const startServer = async () => {
  try {
    const { port } = validateRuntimeConfig();
    const phonepeStatus = getPhonePeConfigurationStatus();
    console.log(
      `PhonePe ${phonepeStatus.environment || "environment"} setup: gateway ${
        phonepeStatus.gatewayReady ? "ready" : "incomplete"
      }; redirect ${phonepeStatus.redirectReady ? "ready" : "incomplete"}; webhook ${
        phonepeStatus.webhookReady ? "ready" : "incomplete"
      }.`
    );
    if (!phonepeStatus.ready) {
      console.warn("PhonePe setup issues:", phonepeStatus.issues);
    }
    await connectDB();
    startNotificationDeliveryWorker();
    startNotificationOutboxWorker();
    const stopPhonePeReconciliationWorker = phonepeStatus.gatewayReady
      ? startPhonePeReconciliationWorker()
      : () => {};

    const server = app.listen(port, () => {
      console.log(`Nishree Attire API running on port ${port}`);
      console.log(`Health check: http://localhost:${port}/api/health`);
      console.log(
        isTransactionalEmailConfigured()
          ? "Resend email API is configured."
          : "Resend email API is not configured in this environment."
      );
    });

    let shutdownPromise = null;
    const shutdown = (signal) => {
      if (shutdownPromise) {
        return shutdownPromise;
      }
      console.log(`${signal} received. Closing server...`);
      shutdownPromise = (async () => {
        const forceExitTimer = setTimeout(() => {
          console.error("Graceful shutdown timed out.");
          process.exit(1);
        }, 30_000);
        try {
          server.closeIdleConnections?.();
          const serverClosed = new Promise((resolve, reject) => {
            server.close((error) => (error ? reject(error) : resolve()));
          });
          await Promise.all([
            stopNotificationDeliveryWorker(),
            stopNotificationOutboxWorker(),
            Promise.resolve(stopPhonePeReconciliationWorker()),
            serverClosed,
          ]);
          await mongoose.disconnect();
          console.log("HTTP server and database connections closed.");
        } catch (error) {
          console.error("Graceful shutdown failed:", error.message);
          process.exitCode = 1;
        } finally {
          clearTimeout(forceExitTimer);
        }
      })();
      return shutdownPromise;
    };

    process.once("SIGINT", () => void shutdown("SIGINT"));
    process.once("SIGTERM", () => void shutdown("SIGTERM"));
  } catch (error) {
    console.error("Backend startup failed:", error.message);
    process.exitCode = 1;
  }
};

startServer();
