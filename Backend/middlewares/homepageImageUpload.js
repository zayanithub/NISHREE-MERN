import multer from "multer";
import {
  MAX_WELCOME_OFFER_IMAGE_SIZE,
  validateWelcomeOfferImageMetadata,
} from "../service/welcomeOfferImageValidation.js";

const MAX_IMAGES = 8;

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_WELCOME_OFFER_IMAGE_SIZE,
    files: MAX_IMAGES,
    fields: 10,
    parts: MAX_IMAGES + 10,
  },
  fileFilter: (_req, file, callback) => {
    try {
      validateWelcomeOfferImageMetadata(file);
      return callback(null, true);
    } catch (error) {
      return callback(error);
    }
  },
});

const handleUpload = (upload, { maxImages = MAX_IMAGES } = {}) => (req, res, next) => {
  upload(req, res, (error) => {
    if (!error) return next();

    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        return res.status(413).json({
          success: false,
          message: "Each image must be 5 MB or smaller.",
        });
      }
      if (
        error.code === "LIMIT_FILE_COUNT"
      ) {
        return res.status(400).json({
          success: false,
          message: `Upload a maximum of ${maxImages} image${maxImages === 1 ? "" : "s"} per request.`,
        });
      }
      if (error.code === "LIMIT_UNEXPECTED_FILE") {
        return res.status(400).json({
          success: false,
          message: maxImages === 1
            ? "Upload one image using the image field."
            : `Upload a maximum of ${maxImages} images per request using the correct field.`,
        });
      }
      return res.status(400).json({
        success: false,
        message: "Invalid image upload request.",
      });
    }

    if (error.statusCode === 400 || error.statusCode === 413) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    return next(error);
  });
};

export const uploadHomepageImages = handleUpload(imageUpload.array("images", MAX_IMAGES));
const uploadSingleImage = handleUpload(imageUpload.single("image"), { maxImages: 1 });
export const replaceHomepageImage = uploadSingleImage;
export const uploadWelcomeOfferImageFile = uploadSingleImage;
