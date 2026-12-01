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
  taxableValue,
  state,
  paymentMethod,
  settings = {},
}) => {
  const taxable = roundMoney(taxableValue);
  const local = isTamilNadu(state);
  const gstAmount = roundMoney(taxable * Number(settings.gstRate ?? 5) / 100);
  const platformFee = paymentMethod === "phonepe"
    ? roundMoney(taxable * Number(settings.platformFeeRate ?? 3) / 100)
    : 0;
  const codFee = paymentMethod === "cod" ? Number(settings.codFee ?? 65) : 0;
  const localDelivery = (Number(settings.localMin ?? 70) + Number(settings.localMax ?? 80)) / 2;
  const interstateDelivery = (Number(settings.interstateMin ?? 80) + Number(settings.interstateMax ?? 100)) / 2;
  const shippingAmount = roundMoney(local ? localDelivery : interstateDelivery);

  return {
    taxableValue: taxable,
    gstRate: Number(settings.gstRate ?? 5),
    cgstAmount: local ? roundMoney(gstAmount / 2) : 0,
    sgstAmount: local ? roundMoney(gstAmount / 2) : 0,
    igstAmount: local ? 0 : gstAmount,
    taxAmount: gstAmount,
    shippingAmount,
    codFee,
    platformFee,
    totalAmount: roundMoney(taxable + gstAmount + shippingAmount + codFee + platformFee),
  };
};
