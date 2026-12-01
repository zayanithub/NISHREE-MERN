import TaxSettings from "../models/TaxSettings.js";

export const getPublicTaxSettingsController = async (_req, res, next) => {
  try {
    const stored = await TaxSettings.findOne({ key: "store" }).lean();
    const settings = stored || new TaxSettings().toObject();
    return res.status(200).json({
      success: true,
      taxSettings: {
        gstRate: settings.gstRate,
        delivery: settings.delivery,
        codFee: settings.codFee,
        platformFeeRate: settings.platformFeeRate,
      },
    });
  } catch (error) {
    return next(error);
  }
};
