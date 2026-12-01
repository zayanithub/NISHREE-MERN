import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getTamilNaduDeliveryEstimate,
  getTamilNaduPincodeDetails,
} from './deliveryEstimate.js';

test('looks up an exact Chennai PIN and its estimate', () => {
  assert.deepEqual(getTamilNaduPincodeDetails('600005'), {
    pincode: '600005',
    districts: ['CHENNAI'],
    isChennai: true,
  });
  assert.equal(getTamilNaduDeliveryEstimate('600005').days, '3–4 days');
});

test('looks up supported PINs in other Tamil Nadu districts', () => {
  assert.deepEqual(getTamilNaduPincodeDetails('641001'), {
    pincode: '641001',
    districts: ['COIMBATORE'],
    isChennai: false,
  });
  assert.equal(getTamilNaduDeliveryEstimate('641001').days, '5–10 days');
});

test('uses the longer estimate for a PIN assigned to multiple districts', () => {
  assert.equal(getTamilNaduDeliveryEstimate('600019').days, '5–10 days');
});

test('rejects malformed, unknown, and non-Tamil Nadu PINs', () => {
  assert.equal(getTamilNaduPincodeDetails('12A456'), null);
  assert.equal(getTamilNaduPincodeDetails('000123'), null);
  assert.equal(getTamilNaduPincodeDetails('999999'), null);
  assert.equal(getTamilNaduDeliveryEstimate('600005', 'Karnataka'), null);
});
