import test from "node:test";
import assert from "node:assert/strict";
import {
  assertTaxSettingsConfirmedForProduction,
  calculateIndiaOrderTotals,
  isTamilNadu,
} from "../utils/indiaTax.js";

test("Tamil Nadu prepaid orders split GST and add platform and local delivery fees", () => {
  assert.deepEqual(calculateIndiaOrderTotals({
    taxableValue: 1000,
    state: "Tamil Nadu",
    paymentMethod: "phonepe",
  }), {
    taxableValue: 1000,
    gstRate: 5,
    cgstAmount: 25,
    sgstAmount: 25,
    igstAmount: 0,
    taxAmount: 50,
    shippingAmount: 75,
    codFee: 0,
    platformFee: 30,
    totalAmount: 1155,
  });
});

test("interstate COD orders use IGST and do not charge the prepaid gateway fee", () => {
  const result = calculateIndiaOrderTotals({
    taxableValue: 1000,
    state: "Karnataka",
    paymentMethod: "cod",
  });
  assert.equal(result.igstAmount, 50);
  assert.equal(result.cgstAmount + result.sgstAmount, 0);
  assert.equal(result.shippingAmount, 90);
  assert.equal(result.codFee, 65);
  assert.equal(result.platformFee, 0);
  assert.equal(result.totalAmount, 1205);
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

test("configured delivery and handling rates are applied by the server calculation", () => {
  const result = calculateIndiaOrderTotals({
    taxableValue: 2000,
    state: "Tamil Nadu",
    paymentMethod: "cod",
    settings: {
      localMin: 70,
      localMax: 80,
      codFee: 70,
      platformFeeRate: 3,
    },
  });
  assert.equal(result.shippingAmount, 75);
  assert.equal(result.codFee, 70);
  assert.equal(result.platformFee, 0);
  assert.equal(result.totalAmount, 2245);
});
