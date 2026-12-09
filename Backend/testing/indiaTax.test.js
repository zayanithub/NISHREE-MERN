import test from "node:test";
import assert from "node:assert/strict";
import {
  assertTaxSettingsConfirmedForProduction,
  calculateIndiaOrderTotals,
  isTamilNadu,
} from "../utils/indiaTax.js";

test("Tamil Nadu prepaid orders extract included GST and add only local delivery", () => {
  assert.deepEqual(calculateIndiaOrderTotals({
    productAmount: 1000,
    state: "Tamil Nadu",
  }), {
    taxableValue: 952.38,
    productAmount: 1000,
    gstRate: 5,
    cgstAmount: 23.81,
    sgstAmount: 23.81,
    igstAmount: 0,
    taxAmount: 47.62,
    shippingAmount: 75,
    codFee: 0,
    platformFee: 0,
    totalAmount: 1075,
  });
});

test("interstate COD orders extract included IGST and do not add handling or gateway fees", () => {
  const result = calculateIndiaOrderTotals({
    productAmount: 1000,
    state: "Karnataka",
  });
  assert.equal(result.igstAmount, 47.62);
  assert.equal(result.cgstAmount + result.sgstAmount, 0);
  assert.equal(result.shippingAmount, 90);
  assert.equal(result.codFee, 0);
  assert.equal(result.platformFee, 0);
  assert.equal(result.totalAmount, 1090);
});

test("Tamil Nadu state aliases are normalized", () => {
  assert.equal(isTamilNadu("TN"), true);
  assert.equal(isTamilNadu("Tamil Nadu"), true);
  assert.equal(isTamilNadu("Kerala"), false);
});

test("production tax defaults remain blocked until the business configuration is confirmed", (t) => {
  const previousEnvironment = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  t.after(() => {
    if (previousEnvironment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnvironment;
  });

  assert.throws(
    () => assertTaxSettingsConfirmedForProduction({ gstRate: 5 }),
    { statusCode: 503 }
  );
  assert.doesNotThrow(() =>
    assertTaxSettingsConfirmedForProduction({
      gstRate: 0,
      taxConfigurationConfirmed: true,
    })
  );
});

test("configured delivery rates are applied without adding legacy customer fees", () => {
  const result = calculateIndiaOrderTotals({
    productAmount: 2000,
    state: "Tamil Nadu",
    settings: {
      localMin: 70,
      localMax: 80,
      codFee: 70,
      platformFeeRate: 3,
    },
  });
  assert.equal(result.shippingAmount, 75);
  assert.equal(result.taxAmount, 95.24);
  assert.equal(result.codFee, 0);
  assert.equal(result.platformFee, 0);
  assert.equal(result.totalAmount, 2075);
});
