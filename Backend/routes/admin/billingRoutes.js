import { Router } from "express";
import {
  createCreditNoteController,
  createCustomOrderController,
  getTaxSettingsController,
  listCustomOrdersController,
  listBillingInvoicesController,
  listCreditNotesController,
  updateTaxSettingsController,
} from "../../controllers/adminBillingController.js";
import adminAuthMiddleware from "../../middlewares/adminAuthMiddleware.js";
import requirePermission from "../../middlewares/requirePermission.js";
import {
  downloadAdminInvoicePdfController,
} from "../../controllers/invoiceController.js";

const router = Router();
router.use(adminAuthMiddleware);
router.get("/invoices/:invoiceId/pdf", requirePermission("orders", "read"), downloadAdminInvoicePdfController);
router.get("/invoices", requirePermission("orders", "read"), listBillingInvoicesController);
router.post("/custom-orders", requirePermission("orders", "update"), createCustomOrderController);
router.get("/custom-orders", requirePermission("orders", "read"), listCustomOrdersController);
router.get("/tax-settings", requirePermission("settings", "read"), getTaxSettingsController);
router.patch("/tax-settings", requirePermission("settings", "update"), updateTaxSettingsController);
router.get("/credit-notes", requirePermission("refunds", "read"), listCreditNotesController);
router.post("/invoices/:invoiceId/credit-notes", requirePermission("refunds", "create"), createCreditNoteController);
export default router;
