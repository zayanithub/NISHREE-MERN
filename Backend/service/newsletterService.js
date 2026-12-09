import Newsletter from "../models/Newsletter.js";

export const subscribeToNewsletter = async (email, {
  source = "website",
  perkCode = "",
  offerRevision,
} = {}) => {
  const normalizedEmail = String(email).trim().toLowerCase();
  const subscriptionFields = {
    status: "subscribed",
    consentAt: new Date(),
    unsubscribedAt: null,
    verificationTokenHash: null,
    source,
    perkCode,
  };
  if (source === "welcome") {
    subscriptionFields.welcomeOfferRevision = offerRevision;
    subscriptionFields.welcomeOfferClaimedAt = new Date();
  }

  try {
    await Newsletter.findOneAndUpdate(
      { email: normalizedEmail },
      {
        $set: subscriptionFields,
        $setOnInsert: { email: normalizedEmail },
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
    await Newsletter.updateOne({ email: normalizedEmail }, { $set: subscriptionFields });
  }

  return { subscribed: true };
};
