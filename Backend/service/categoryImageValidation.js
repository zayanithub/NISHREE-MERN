export const MAX_CATEGORY_IMAGE_SIZE = 5 * 1024 * 1024;

export const CATEGORY_IMAGE_TYPES = Object.freeze({
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
});

const createError = (message, statusCode) =>
  Object.assign(new Error(message), { statusCode });

const matchesImageSignature = (buffer, mimeType) => {
  if (mimeType === "image/jpeg") {
    return buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff;
  }

  if (mimeType === "image/png") {
    return buffer.length >= 8 &&
      buffer.subarray(0, 8).equals(
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
      );
  }

  if (mimeType === "image/webp") {
    return buffer.length >= 12 &&
      buffer.toString("ascii", 0, 4) === "RIFF" &&
      buffer.toString("ascii", 8, 12) === "WEBP";
  }

  return false;
};

export const validateCategoryImageFile = (file) => {
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    throw createError("The uploaded category image is empty or invalid.", 400);
  }

  if (file.buffer.length > MAX_CATEGORY_IMAGE_SIZE) {
    throw createError("Category images must be 5 MB or smaller.", 413);
  }

  if (
    !Object.values(CATEGORY_IMAGE_TYPES).includes(file.mimetype) ||
    !matchesImageSignature(file.buffer, file.mimetype)
  ) {
    throw createError(
      "The uploaded file is not a valid JPG, PNG or WEBP image.",
      400
    );
  }
};
