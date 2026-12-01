const roundMoney = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

export function calculateCheckoutBreakdown({
  taxableValue,
  state,
  paymentMethod,
  localDeliveryMin = 70,
  localDeliveryMax = 80,
  interstateDeliveryMin = 80,
  interstateDeliveryMax = 100,
  codHandlingFee = 65,
  platformFeeRate = 3,
}) {
  const taxable = roundMoney(taxableValue);
  const normalizedState = String(state || '').trim().toLowerCase().replace(/[^a-z]/g, '');
  const isTamilNadu = normalizedState === 'tamilnadu' || normalizedState === 'tn' || normalizedState === '33';
  const gst = roundMoney(taxable * 0.05);
  const shipping = isTamilNadu
    ? (Number(localDeliveryMin) + Number(localDeliveryMax)) / 2
    : (Number(interstateDeliveryMin) + Number(interstateDeliveryMax)) / 2;
  const codFee = paymentMethod === 'cod' ? Number(codHandlingFee) : 0;
  const platformFee = paymentMethod === 'phonepe' ? roundMoney(taxable * Number(platformFeeRate) / 100) : 0;

  return {
    taxableValue: taxable,
    cgst: isTamilNadu ? roundMoney(gst / 2) : 0,
    sgst: isTamilNadu ? roundMoney(gst / 2) : 0,
    igst: isTamilNadu ? 0 : gst,
    shipping,
    codFee,
    platformFee,
    total: roundMoney(taxable + gst + shipping + codFee + platformFee),
    local: isTamilNadu,
  };
}
