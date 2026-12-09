import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanProductDescription } from './productDescription.js';

test('keeps saree features and removes pricing, shipping, and sales copy', () => {
  const description = [
    'Pure Handloom Katan Silk Sarees',
    'All Over Kaduwa Booti',
    'Antique Zari',
    'Includes Blouse Piece',
    'Price : ₹9000',
    'நேரடி உற்பத்தி விலை',
    'Free Shipping',
    'Open Orders',
    'Book Fast',
    'Silk Mark Certified',
  ].join('\n');

  assert.equal(
    cleanProductDescription(description),
    ['Pure Handloom Katan Silk Sarees', 'All Over Kaduwa Booti', 'Antique Zari', 'Includes Blouse Piece', 'Silk Mark Certified'].join('\n'),
  );
});

test('returns an empty description when it contains only commercial copy', () => {
  assert.equal(
    cleanProductDescription('₹1775\nFREE SHIPPING\nReady to Dispatch\nBook It Fast'),
    '',
  );
});
