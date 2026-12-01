import { Router } from "express";
import {
  addAdminSupportReplyController,
  getAdminSupportTicketController,
  listAdminSupportTicketsController,
  updateAdminSupportTicketStatusController,
} from "../../controllers/supportTicketController.js";
import adminAuthMiddleware from "../../middlewares/adminAuthMiddleware.js";
import requirePermission from "../../middlewares/requirePermission.js";
import validate from "../../middlewares/validateMiddleware.js";
import {
  createSupportReplySchema,
  updateSupportTicketStatusSchema,
} from "../../validations/supportTicketValidation.js";

const router = Router();

router.use(adminAuthMiddleware);
router.get("/", requirePermission("support", "read"), listAdminSupportTicketsController);
router.get("/:ticketId", requirePermission("support", "read"), getAdminSupportTicketController);
router.post(
  "/:ticketId/replies",
  requirePermission("support", "update"),
  validate(createSupportReplySchema),
  addAdminSupportReplyController,
);
router.patch(
  "/:ticketId/status",
  requirePermission("support", "update"),
  validate(updateSupportTicketStatusSchema),
  updateAdminSupportTicketStatusController,
);

export default router;
