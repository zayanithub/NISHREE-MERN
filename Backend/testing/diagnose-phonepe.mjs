import "dotenv/config";
import { getPhonePeConfigurationStatus } from "../service/phonepeClient.js";

const status = getPhonePeConfigurationStatus();

console.log(
  `PhonePe ${status.environment || "environment"} setup: gateway ${
    status.gatewayReady ? "ready" : "incomplete"
  }; redirect ${status.redirectReady ? "ready" : "incomplete"}; webhook ${
    status.webhookReady ? "ready" : "incomplete"
  }.`
);

if (status.issues.length) {
  for (const issue of status.issues) {
    console.error(`- ${issue}`);
  }
  process.exitCode = 1;
} else {
  console.log(
    "Gateway, redirect, and webhook settings are present. Credential values were not displayed."
  );
}
