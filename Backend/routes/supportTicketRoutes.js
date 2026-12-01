import { Router } from "express";
import rateLimit from "express-rate-limit";
import {
  addCustomerSupportReplyController,
  createCustomerSupportTicketController,
  getCustomerSupportTicketController,
  listCustomerSupportTicketsController,
} from "../controllers/supportTicketController.js";
import authMiddleware from "../middlewares/authMiddleware.js";
import validate from "../middlewares/validateMiddleware.js";
import {
  createSupportReplySchema,
  createSupportTicketSchema,
} from "../validations/supportTicketValidation.js";

const router = Router();
const supportWriteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 12,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { success: false, message: "Too many support requests. Please try again later." },
});

router.use(authMiddleware);
router.get("/", listCustomerSupportTicketsController);
router.post("/", supportWriteLimiter, validate(createSupportTicketSchema), createCustomerSupportTicketController);
router.get("/:ticketId", getCustomerSupportTicketController);
router.post("/:ticketId/replies", supportWriteLimiter, validate(createSupportReplySchema), addCustomerSupportReplyController);

export default router;
