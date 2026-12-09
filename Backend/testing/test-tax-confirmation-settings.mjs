import test from "node:test";
import assert from "node:assert/strict";

import TaxSettings from "../models/TaxSettings.js";
import {
  updateTaxSettingsController,
} from "../controllers/adminBillingController.js";

const currentSettings = () => ({
  storeName: "Store",
  address: "Business address",
  state: "Tamil Nadu",
  gstin: "",
  hsnCodes: { cotton: "unconfirmed", silk: "unconfirmed", synthetic: "unconfirmed" },
  delivery: { localMin: 70, localMax: 80, interstateMin: 80, interstateMax: 100 },
  codFee: 65,
  platformFeeRate: 3,
  invoicePrefix: "INV",
  taxConfigurationConfirmed: true,
  invoiceIssuanceConfirmed: true,
});

const callController = async (body, t) => {
  let update;
  let responseBody;
  let nextError;
  const settings = currentSettings();
  t.mock.method(TaxSettings, "findOne", () => ({
    lean: async () => settings,
  }));
  t.mock.method(TaxSettings, "findOneAndUpdate", async (_filter, updateData) => {
    update = updateData;
    return updateData.$set;
  });
  const response = {
    status(code) {
      assert.equal(code, 200);
      return this;
    },
    json(value) {
      responseBody = value;
      return this;
    },
  };
  await updateTaxSettingsController({ body }, response, (error) => {
    nextError = error;
  });
  return { update, responseBody, nextError };
};

test("changing tax-relevant business settings clears old confirmations", async (t) => {
  const result = await callController({ state: "Karnataka" }, t);
  assert.equal(result.nextError, undefined);
  assert.equal(result.update.$set.taxConfigurationConfirmed, false);
  assert.equal(result.update.$set.invoiceIssuanceConfirmed, false);
  assert.equal(Object.hasOwn(result.update.$set, "codFee"), false);
  assert.equal(Object.hasOwn(result.update.$set, "platformFeeRate"), false);
});

test("legacy COD and platform fee settings can no longer be updated", async (t) => {
  const result = await callController({ codFee: 65, platformFeeRate: 3 }, t);
  assert.equal(result.nextError.statusCode, 400);
  assert.equal(result.nextError.message, "Unsupported tax setting(s): codFee, platformFeeRate.");
});

test("reconfirmation is explicit", async (t) => {
  const confirmed = await callController({
    taxConfigurationConfirmed: true,
    invoiceIssuanceConfirmed: true,
  }, t);
  assert.equal(confirmed.nextError, undefined);
  assert.equal(confirmed.responseBody.settings.taxConfigurationConfirmed, true);
  assert.equal(confirmed.responseBody.settings.invoiceIssuanceConfirmed, true);
});

test("invoice issuance cannot be confirmed without tax configuration", async (t) => {
  const invalid = await callController({
    taxConfigurationConfirmed: false,
    invoiceIssuanceConfirmed: true,
  }, t);
  assert.equal(invalid.nextError.statusCode, 400);
});
