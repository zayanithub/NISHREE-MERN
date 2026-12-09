import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_WELCOME_OFFER_IMAGE_SIZE,
  validateWelcomeOfferImageFile,
  validateWelcomeOfferImageMetadata,
} from "../service/welcomeOfferImageValidation.js";

const file = (originalname, mimetype, bytes) => ({
  originalname,
  mimetype,
  size: bytes.length,
  buffer: Buffer.from(bytes),
});

test("validates JPEG, PNG and WebP image signatures", () => {
  const samples = [
    file("image.jpg", "image/jpeg", [0xff, 0xd8, 0xff, 0x00]),
    file("image.png", "image/png", [137, 80, 78, 71, 13, 10, 26, 10]),
    file("image.webp", "image/webp", Buffer.from("RIFF0000WEBP", "ascii")),
  ];
  for (const sample of samples) assert.doesNotThrow(() => validateWelcomeOfferImageFile(sample));
});

test("rejects mismatched filename extensions, MIME types and image bytes", () => {
  assert.throws(() => validateWelcomeOfferImageMetadata({
    originalname: "image.svg",
    mimetype: "image/png",
  }), { statusCode: 400 });
  assert.throws(() => validateWelcomeOfferImageMetadata({
    originalname: "image.jpg",
    mimetype: "image/png",
  }), { statusCode: 400 });
  assert.throws(() => validateWelcomeOfferImageFile(file("image.png", "image/png", [0xff, 0xd8, 0xff])), {
    statusCode: 400,
  });
});

test("rejects empty and oversized image files", () => {
  assert.throws(() => validateWelcomeOfferImageFile(file("empty.jpg", "image/jpeg", [])), {
    statusCode: 400,
  });
  assert.throws(() => validateWelcomeOfferImageFile({
    ...file("large.jpg", "image/jpeg", [0xff, 0xd8, 0xff]),
    size: MAX_WELCOME_OFFER_IMAGE_SIZE + 1,
  }), { statusCode: 413 });
});
