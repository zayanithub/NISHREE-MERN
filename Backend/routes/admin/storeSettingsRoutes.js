import { Router } from "express";
import {
  getAdminStoreSettingsController,
  updateAdminStoreSettingsController,
  uploadWelcomeOfferImageController,
} from "../../controllers/adminStoreSettingsController.js";
import adminAuthMiddleware from "../../middlewares/adminAuthMiddleware.js";
import requirePermission from "../../middlewares/requirePermission.js";
import { uploadWelcomeOfferImageFile } from "../../middlewares/homepageImageUpload.js";
import validate from "../../middlewares/validateMiddleware.js";
import { updateStoreSettingsSchema } from "../../validations/storeSettingsValidation.js";

const router = Router();
router.use(adminAuthMiddleware);
router.get("/", requirePermission("settings", "read"), getAdminStoreSettingsController);
router.patch("/", requirePermission("settings", "update"), validate(updateStoreSettingsSchema), updateAdminStoreSettingsController);
router.post(
  "/welcome-offer-image",
  requirePermission("settings", "update"),
  uploadWelcomeOfferImageFile,
  uploadWelcomeOfferImageController
);
export default router;
