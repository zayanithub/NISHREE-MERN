import mongoose from "mongoose";

const supportMessageSchema = new mongoose.Schema(
  {
    senderType: {
      type: String,
      enum: ["customer", "admin"],
      required: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 3000,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const supportTicketSchema = new mongoose.Schema(
  {
    ticketNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    customer: {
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
    contactPhone: {
      type: String,
      trim: true,
      maxlength: 20,
      default: "",
    },
    category: {
      type: String,
      enum: [
        "order_issue",
        "payment_issue",
        "delivery_issue",
        "return_exchange",
        "product_related",
        "account_issue",
        "other",
      ],
      required: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 150,
    },
    status: {
      type: String,
      enum: [
        "open",
        "in_progress",
        "waiting_for_customer",
        "resolved",
        "closed",
      ],
      default: "open",
      index: true,
    },
    messages: {
      type: [supportMessageSchema],
      validate: {
        validator: (messages) => Array.isArray(messages) && messages.length > 0,
        message: "A support ticket must include its initial message.",
      },
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

supportTicketSchema.index({ customer: 1, createdAt: -1, _id: -1 });
supportTicketSchema.index({ status: 1, updatedAt: -1, _id: -1 });

const SupportTicket = mongoose.model("SupportTicket", supportTicketSchema);

export default SupportTicket;
