import { getPublicStoreDetails } from "../service/storeSettingsService.js";

export const getPublicStoreSettingsController = async (req, res, next) => {
  try {
    const settings = await getPublicStoreDetails();
    const revision = String(settings.welcomeOfferModal?.revision || 1);
    const claimedRevision = req.cookies?.["nishree-welcome-offer-claim"];
    return res.status(200).json({
      success: true,
      settings,
      visitorState: { welcomeOfferClaimed: claimedRevision === revision },
    });
  } catch (error) {
    return next(error);
  }
};
