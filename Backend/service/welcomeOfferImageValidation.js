import path from "node:path";

export const MAX_WELCOME_OFFER_IMAGE_SIZE = 5 * 1024 * 1024;
export const WELCOME_OFFER_IMAGE_TYPES = Object.freeze({
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
});

const createError = (message, statusCode) => Object.assign(new Error(message), { statusCode });

const matchesImageSignature = (buffer, mimeType) => {
  if (mimeType === "image/jpeg") {
    return buffer.length >= 3
      && buffer[0] === 0xff
      && buffer[1] === 0xd8
      && buffer[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return buffer.length >= 8
      && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }
  if (mimeType === "image/webp") {
    return buffer.length >= 12
      && buffer.toString("ascii", 0, 4) === "RIFF"
      && buffer.toString("ascii", 8, 12) === "WEBP";
  }
  return false;
};

export const validateWelcomeOfferImageMetadata = (file) => {
  const extension = path.extname(file?.originalname || "").toLowerCase();
  if (WELCOME_OFFER_IMAGE_TYPES[extension] !== file?.mimetype) {
    throw createError("Invalid image format. Only JPG, JPEG, PNG and WEBP images are allowed.", 400);
  }
  if (Number.isFinite(file.size) && file.size > MAX_WELCOME_OFFER_IMAGE_SIZE) {
    throw createError("The welcome image must be 5 MB or smaller.", 413);
  }
};

export const validateWelcomeOfferImageFile = (file) => {
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    throw createError("Select a valid image to upload.", 400);
  }
  validateWelcomeOfferImageMetadata(file);
  if (file.buffer.length > MAX_WELCOME_OFFER_IMAGE_SIZE) {
    throw createError("The welcome image must be 5 MB or smaller.", 413);
  }
  if (!matchesImageSignature(file.buffer, file.mimetype)) {
    throw createError("The image contents do not match the selected JPG, PNG or WebP format.", 400);
  }
};
