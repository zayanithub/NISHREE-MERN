import mongoose from "mongoose";

const productReviewSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
      index: true,
    },

    productName: {
      type: String,
      trim: true,
      default: "",
    },

    variantName: {
      type: String,
      trim: true,
      default: "",
      maxlength: 120,
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      default: null,
    },

    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      validate: {
        validator: Number.isInteger,
        message: "Rating must be a whole number between 1 and 5",
      },
    },

    title: {
      type: String,
      trim: true,
      maxlength: 150,
      default: "",
    },

    comment: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: "",
    },

    fit: {
      type: Number,
      min: 0,
      max: 5,
      default: 0,
      validate: {
        validator: Number.isInteger,
        message: "Fit rating must be a whole number between 0 and 5.",
      },
    },

    tags: {
      type: [{ type: String, trim: true, maxlength: 40 }],
      default: [],
      validate: {
        validator: (tags) => tags.length <= 3 && new Set(tags).size === tags.length,
        message: "A review can include up to 3 unique tags.",
      },
    },

    recommend: {
      type: Boolean,
      default: null,
    },

    displayName: {
      type: String,
      trim: true,
      maxlength: 80,
      default: "",
    },

    initialOnly: {
      type: Boolean,
      default: true,
    },

    images: {
      type: [{
        url: { type: String, required: true },
        publicId: { type: String, required: true },
      }],
      default: [],
      validate: {
        validator: (images) => images.length <= 5,
        message: "A review can include no more than 5 images.",
      },
    },

    isVerifiedPurchase: {
      type: Boolean,
      default: false,
    },

    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
    },

    moderatedAt: {
      type: Date,
      default: null,
    },

    moderatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AdminUser",
      default: null,
    },

    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

productReviewSchema.index({
  product: 1,
  status: 1,
  createdAt: -1,
});
productReviewSchema.index({
  user: 1,
  createdAt: -1,
});

productReviewSchema.index(
  { product: 1, user: 1, order: 1 },
  {
    unique: true,
    partialFilterExpression: {
      order: { $type: "objectId" },
    },
  }
);

const ProductReview = mongoose.model(
  "ProductReview",
  productReviewSchema
);

export default ProductReview;