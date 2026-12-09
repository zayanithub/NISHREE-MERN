const roundMoney = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

export function calculateCheckoutBreakdown({
  productAmount,
  state,
  gstRate = 5,
  localDeliveryMin = 70,
  localDeliveryMax = 80,
  interstateDeliveryMin = 80,
  interstateDeliveryMax = 100,
}) {
  const products = roundMoney(productAmount);
  const normalizedState = String(state || '').trim().toLowerCase().replace(/[^a-z]/g, '');
  const isTamilNadu = normalizedState === 'tamilnadu' || normalizedState === 'tn' || normalizedState === '33';
  const rate = Math.max(0, Number(gstRate) || 0);
  const gst = rate > 0 ? roundMoney(products * rate / (100 + rate)) : 0;
  const taxable = roundMoney(products - gst);
  const shipping = isTamilNadu
    ? (Number(localDeliveryMin) + Number(localDeliveryMax)) / 2
    : (Number(interstateDeliveryMin) + Number(interstateDeliveryMax)) / 2;
  const cgst = isTamilNadu ? roundMoney(gst / 2) : 0;

  return {
    productAmount: products,
    taxableValue: taxable,
    includedGst: gst,
    cgst,
    sgst: isTamilNadu ? roundMoney(gst - cgst) : 0,
    igst: isTamilNadu ? 0 : gst,
    shipping,
    total: roundMoney(products + shipping),
    local: isTamilNadu,
  };
}
