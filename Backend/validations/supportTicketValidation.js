import { z } from "zod";

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-f\d]{24}$/i, "Please provide a valid MongoDB ID");

export const createSupportTicketSchema = z
  .object({
    orderId: objectIdSchema.optional(),
    contactPhone: z.string().trim().max(20).regex(/^[+]?[0-9\s().-]{7,20}$/).optional(),
    category: z.enum([
      "order_issue",
      "payment_issue",
      "delivery_issue",
      "return_exchange",
      "product_related",
      "account_issue",
      "other",
    ]),
    subject: z.string().trim().min(3).max(150),
    message: z.string().trim().min(10).max(3000),
  })
  .strict();

export const createSupportReplySchema = z
  .object({
    message: z.string().trim().min(10).max(3000),
  })
  .strict();

export const updateSupportTicketStatusSchema = z
  .object({
    status: z.enum([
      "open",
      "in_progress",
      "waiting_for_customer",
      "resolved",
      "closed",
    ]),
  })
  .strict();
