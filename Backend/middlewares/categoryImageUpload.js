import multer from "multer";
import path from "node:path";
import {
  CATEGORY_IMAGE_TYPES,
  MAX_CATEGORY_IMAGE_SIZE,
} from "../service/categoryImageValidation.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_CATEGORY_IMAGE_SIZE,
    files: 1,
    fields: 10,
    parts: 11,
  },
  fileFilter: (_req, file, callback) => {
    const extension = path.extname(file.originalname || "").toLowerCase();
    if (CATEGORY_IMAGE_TYPES[extension] !== file.mimetype) {
      const error = new Error(
        "Invalid image format. Only JPG, JPEG, PNG and WEBP images are allowed."
      );
      error.statusCode = 400;
      return callback(error);
    }
    return callback(null, true);
  },
});

export const normalizeCategoryMultipartFields = (body) => {
  const fields = { ...body };

  for (const field of ["isActive", "isFeatured"]) {
    if (fields[field] === "true") fields[field] = true;
    if (fields[field] === "false") fields[field] = false;
  }

  if (typeof fields.sortOrder === "string") {
    fields.sortOrder = Number(fields.sortOrder);
  }

  return fields;
};

export const uploadCategoryImage = (req, res, next) => {
  upload.single("image")(req, res, (error) => {
    if (!error) {
      if (req.is("multipart/form-data")) {
        req.body = normalizeCategoryMultipartFields(req.body || {});
      }
      return next();
    }

    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        return res.status(413).json({
          success: false,
          message: "Category images must be 5 MB or smaller.",
        });
      }
      if (error.code === "LIMIT_UNEXPECTED_FILE" || error.code === "LIMIT_FILE_COUNT") {
        return res.status(400).json({
          success: false,
          message: "Upload one category image using the image field.",
        });
      }
      if (error.code === "LIMIT_FIELD_COUNT" || error.code === "LIMIT_PART_COUNT") {
        return res.status(400).json({
          success: false,
          message: "Too many category details were provided.",
        });
      }
      return res.status(400).json({
        success: false,
        message: "Invalid category image upload request.",
      });
    }

    if (error.statusCode === 400) {
      return res.status(400).json({ success: false, message: error.message });
    }
    return next(error);
  });
};
