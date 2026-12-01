import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_CATEGORY_IMAGE_SIZE,
  validateCategoryImageFile,
} from "../service/categoryImageValidation.js";
import { normalizeCategoryMultipartFields } from "../middlewares/categoryImageUpload.js";
import { createCategorySchema } from "../validations/categoryValidation.js";

const imageFile = (mimetype, bytes) => ({
  mimetype,
  buffer: Buffer.from(bytes),
});

test("accepts valid JPEG, PNG and WEBP category image signatures", () => {
  const files = [
    imageFile("image/jpeg", [0xff, 0xd8, 0xff, 0x00]),
    imageFile("image/png", [137, 80, 78, 71, 13, 10, 26, 10]),
    imageFile("image/webp", [...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBP")]),
  ];

  for (const file of files) assert.doesNotThrow(() => validateCategoryImageFile(file));
});

test("rejects empty, oversized and mismatched category image files", () => {
  assert.throws(
    () => validateCategoryImageFile(imageFile("image/jpeg", [])),
    { statusCode: 400 },
  );
  assert.throws(
    () => validateCategoryImageFile(imageFile("image/jpeg", Buffer.alloc(MAX_CATEGORY_IMAGE_SIZE + 1))),
    { statusCode: 413 },
  );
  assert.throws(
    () => validateCategoryImageFile(imageFile("image/png", [0xff, 0xd8, 0xff])),
    { statusCode: 400 },
  );
  assert.throws(
    () => validateCategoryImageFile(imageFile("image/gif", Buffer.from("GIF89a"))),
    { statusCode: 400 },
  );
});

test("normalizes multipart category fields before schema validation", () => {
  const body = normalizeCategoryMultipartFields({
    name: "  Festive Sarees  ",
    slug: "festive-sarees",
    description: "",
    isActive: "true",
    isFeatured: "false",
    sortOrder: "4",
  });

  assert.equal(body.isActive, true);
  assert.equal(body.isFeatured, false);
  assert.equal(body.sortOrder, 4);
  assert.equal(createCategorySchema.safeParse(body).success, true);
});
