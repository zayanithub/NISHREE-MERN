import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_WELCOME_OFFER_IMAGE_SIZE,
  validateWelcomeOfferImageSelection,
} from '../src/admin/welcomeOfferImageValidation.js';

const fakeFile = (name, type, bytes, size = bytes.length) => ({
  name,
  type,
  size,
  slice: (start, end) => ({
    arrayBuffer: async () => Uint8Array.from(bytes.slice(start, end)).buffer,
  }),
});

test('accepts supported image extensions, MIME types and matching signatures', async () => {
  const images = [
    fakeFile('welcome.jpg', 'image/jpeg', [0xff, 0xd8, 0xff, 0x00]),
    fakeFile('welcome.png', 'image/png', [137, 80, 78, 71, 13, 10, 26, 10]),
    fakeFile('welcome.webp', 'image/webp', [...Buffer.from('RIFF0000WEBP', 'ascii')]),
  ];
  for (const image of images) await assert.doesNotReject(validateWelcomeOfferImageSelection(image));
});

test('rejects mismatched type, MIME, or file contents before upload', async () => {
  await assert.rejects(
    validateWelcomeOfferImageSelection(fakeFile('welcome.svg', 'image/png', [137, 80, 78, 71, 13, 10, 26, 10])),
    /Choose a JPG, PNG, or WebP image/,
  );
  await assert.rejects(
    validateWelcomeOfferImageSelection(fakeFile('welcome.jpg', 'image/png', [137, 80, 78, 71, 13, 10, 26, 10])),
    /Choose a JPG, PNG, or WebP image/,
  );
  await assert.rejects(
    validateWelcomeOfferImageSelection(fakeFile('welcome.png', 'image/png', [0xff, 0xd8, 0xff])),
    /contents do not match/,
  );
});

test('rejects empty and oversized files', async () => {
  await assert.rejects(
    validateWelcomeOfferImageSelection(fakeFile('empty.jpg', 'image/jpeg', [])),
    /image is empty/,
  );
  await assert.rejects(
    validateWelcomeOfferImageSelection(
      fakeFile('large.jpg', 'image/jpeg', [0xff, 0xd8, 0xff], MAX_WELCOME_OFFER_IMAGE_SIZE + 1),
    ),
    /5 MB or smaller/,
  );
});
