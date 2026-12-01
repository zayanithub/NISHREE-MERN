import {
  processPhonePeWebhook,
} from "../service/phonepeWebhookService.js";

export const phonepeWebhookController = async (
  req,
  res,
  next
) => {
  try {
    const result = await processPhonePeWebhook({
      rawBody: req.rawBody,
      checksumKeyId: req.get("x-phonepe-checksum-key-id"),
      checksumSignature: req.get("x-phonepe-checksum-signature"),
      authorization: req.get("authorization"),
    });

    return res.status(200).json({
      success: true,
      message: result.duplicate
        ? "PhonePe webhook event was already processed."
        : "PhonePe webhook event processed successfully.",
      ...result,
    });
  } catch (error) {
    return next(error);
  }
};
