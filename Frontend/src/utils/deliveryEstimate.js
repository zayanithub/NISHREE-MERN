import tamilNaduPincodeDirectory from './tamilNaduPincodeDirectory.json' with { type: 'json' };

const tamilNaduPincodes = tamilNaduPincodeDirectory.pincodes;
const validIndianPincode = /^[1-9]\d{5}$/;

export function getTamilNaduPincodeDetails(postalCode) {
  const pincode = String(postalCode ?? '');
  if (!validIndianPincode.test(pincode)) return null;

  const districts = tamilNaduPincodes[pincode];
  if (!districts) return null;

  return {
    pincode,
    districts,
    isChennai: districts.length === 1 && districts[0] === 'CHENNAI',
  };
}

export function getTamilNaduDeliveryEstimate(postalCode, state = '') {
  const normalizedState = String(state).trim().toLowerCase();
  if (normalizedState && !['tamil nadu', 'tamilnadu', 'tn'].includes(normalizedState)) {
    return null;
  }

  const details = getTamilNaduPincodeDetails(postalCode);
  if (!details) return null;

  return {
    region: details.isChennai ? 'Chennai' : 'Tamil Nadu',
    days: details.isChennai ? '3–4 days' : '5–10 days',
    message: details.isChennai
      ? 'Estimated delivery in Chennai: 3–4 days. Courier availability is confirmed at dispatch.'
      : 'Estimated delivery in Tamil Nadu: 5–10 days. Courier availability is confirmed at dispatch.',
  };
}
