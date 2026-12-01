import test from "node:test";
import assert from "node:assert/strict";
import {
  createSupportReplySchema,
  createSupportTicketSchema,
  updateSupportTicketStatusSchema,
} from "../validations/supportTicketValidation.js";

test("support ticket creation accepts a valid order-linked request", () => {
  const result = createSupportTicketSchema.safeParse({
    orderId: "0123456789abcdef01234567",
    contactPhone: "+91 98765 43210",
    category: "delivery_issue",
    subject: "My parcel has not arrived",
    message: "The tracking page has not updated for several days.",
  });
  assert.equal(result.success, true);
});

test("support ticket creation rejects invalid categories and extra identity fields", () => {
  const result = createSupportTicketSchema.safeParse({
    category: "other",
    subject: "Need help",
    message: "Please help me with this request.",
    customerId: "0123456789abcdef01234567",
  });
  assert.equal(result.success, false);
});

test("support ticket phone numbers are optional but must be valid when provided", () => {
  const base = {
    category: "other",
    subject: "Need help",
    message: "Please help me with this request.",
  };
  assert.equal(createSupportTicketSchema.safeParse(base).success, true);
  assert.equal(createSupportTicketSchema.safeParse({ ...base, contactPhone: "12" }).success, false);
});

test("support replies require a useful message and valid admin statuses", () => {
  assert.equal(createSupportReplySchema.safeParse({ message: "Need help" }).success, false);
  assert.equal(updateSupportTicketStatusSchema.safeParse({ status: "resolved" }).success, true);
  assert.equal(updateSupportTicketStatusSchema.safeParse({ status: "paid" }).success, false);
});
