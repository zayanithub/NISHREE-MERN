import {
  getAdminStoreDetails,
  updateStoreDetails,
} from "../service/storeSettingsService.js";
import { uploadWelcomeOfferImage as uploadWelcomeOfferImageService } from "../service/welcomeOfferImageService.js";

export const getAdminStoreSettingsController = async (_req, res, next) => {
  try {
    const settings = await getAdminStoreDetails();
    return res.status(200).json({ success: true, settings });
  } catch (error) {
    return next(error);
  }
};

export const updateAdminStoreSettingsController = async (req, res, next) => {
  try {
    const settings = await updateStoreDetails(req.validatedBody, req.admin.adminId);
    return res.status(200).json({ success: true, message: "Store details saved.", settings });
  } catch (error) {
    return next(error);
  }
};

export const uploadWelcomeOfferImageController = async (req, res, next) => {
  try {
    const result = await uploadWelcomeOfferImageService(req.file, req.admin.adminId);
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return next(error);
  }
};
