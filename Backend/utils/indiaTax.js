const roundMoney = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

export const assertTaxSettingsConfirmedForProduction = (settings) => {
  if (
    process.env.NODE_ENV === "production" &&
    settings?.taxConfigurationConfirmed !== true
  ) {
    const error = new Error(
      "Checkout is disabled until the business and accountant confirm the tax configuration."
    );
    error.statusCode = 503;
    throw error;
  }
};

export const isTamilNadu = (state) => {
  const normalized = String(state || "").trim().toLowerCase().replace(/[^a-z]/g, "");
  return normalized === "tamilnadu" || normalized === "tn" || normalized === "33";
};

export const calculateIndiaOrderTotals = ({
  productAmount,
  state,
  settings = {},
}) => {
  const products = roundMoney(productAmount);
  const local = isTamilNadu(state);
  const gstRate = Number(settings.gstRate ?? 5);
  const gstAmount = gstRate > 0
    ? roundMoney(products * gstRate / (100 + gstRate))
    : 0;
  const taxable = roundMoney(products - gstAmount);
  const localDelivery = (Number(settings.localMin ?? 70) + Number(settings.localMax ?? 80)) / 2;
  const interstateDelivery = (Number(settings.interstateMin ?? 80) + Number(settings.interstateMax ?? 100)) / 2;
  const shippingAmount = roundMoney(local ? localDelivery : interstateDelivery);

  return {
    taxableValue: taxable,
    productAmount: products,
    gstRate,
    cgstAmount: local ? roundMoney(gstAmount / 2) : 0,
    sgstAmount: local ? roundMoney(gstAmount - roundMoney(gstAmount / 2)) : 0,
    igstAmount: local ? 0 : gstAmount,
    taxAmount: gstAmount,
    shippingAmount,
    codFee: 0,
    platformFee: 0,
    totalAmount: roundMoney(products + shippingAmount),
  };
};
