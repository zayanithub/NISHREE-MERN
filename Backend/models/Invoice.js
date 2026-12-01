import mongoose from "mongoose";

const invoiceItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      default: null,
    },

    hsnCode: { type: String, trim: true, default: "" },

    variant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProductVariant",
      default: null,
    },

    productName: {
      type: String,
      required: true,
      trim: true,
    },

    sku: {
      type: String,
      trim: true,
      default: "",
    },

    quantity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "Quantity must be a whole number",
      },
    },

    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },

    discountAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    taxAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    lineTotal: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const invoiceAddressSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    addressLine1: { type: String, required: true, trim: true },
    addressLine2: { type: String, default: "" },
    landmark: { type: String, default: "" },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    postalCode: { type: String, required: true, trim: true },
    country: { type: String, default: "India", trim: true },
  },
  { _id: false }
);

const sellerSnapshotSchema = new mongoose.Schema({
  storeName: { type: String, default: "" },
  address: { type: String, default: "" },
  state: { type: String, default: "" },
  gstin: { type: String, default: "" },
}, { _id: false });

const invoiceSchema = new mongoose.Schema(
  {
    invoiceNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      default: null,
    },

    customOrder: { type: mongoose.Schema.Types.ObjectId, ref: "CustomOrder", default: null },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },

    customerName: {
      type: String,
      required: true,
      trim: true,
    },

    customerEmail: {
      type: String,
      lowercase: true,
      trim: true,
      default: "",
    },

    customerPhone: {
      type: String,
      required: true,
      trim: true,
    },

    sellerDetails: { type: sellerSnapshotSchema, default: () => ({}) },

    billingAddress: {
      type: invoiceAddressSchema,
      required: true,
    },

    shippingAddress: {
      type: invoiceAddressSchema,
      required: true,
    },

    items: {
      type: [invoiceItemSchema],
      required: true,
      validate: {
        validator: (items) =>
          Array.isArray(items) && items.length > 0,
        message: "Invoice must contain at least one item",
      },
    },

    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },

    discountAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    taxAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    cgstAmount: { type: Number, default: 0, min: 0 },
    sgstAmount: { type: Number, default: 0, min: 0 },
    igstAmount: { type: Number, default: 0, min: 0 },

    shippingAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    codFee: { type: Number, default: 0, min: 0 },
    platformFee: { type: Number, default: 0, min: 0 },

    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },

    currency: {
      type: String,
      enum: ["INR"],
      default: "INR",
    },

    paymentMethod: {
      type: String,
      enum: ["razorpay", "phonepe", "cod"],
      required: true,
    },

    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "partially_refunded", "refunded"],
      required: true,
    },

    status: {
      type: String,
      enum: ["draft", "issued"],
      default: "draft",
      index: true,
    },

    issuedAt: {
      type: Date,
      default: null,
    },

    pdf: {
      storageKey: { type: String, default: null },
      sha256: { type: String, default: null },
      fileSize: { type: Number, default: null, min: 0 },
      generatedAt: { type: Date, default: null },
    },

    notes: {
      type: String,
      default: "",
      maxlength: 1000,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

invoiceSchema.index({ order: 1 }, { unique: true, partialFilterExpression: { order: { $type: "objectId" } } });
invoiceSchema.index({ customOrder: 1 }, { unique: true, partialFilterExpression: { customOrder: { $type: "objectId" } } });
invoiceSchema.index({ user: 1, issuedAt: -1 });

const Invoice = mongoose.model("Invoice", invoiceSchema);

export default Invoice;