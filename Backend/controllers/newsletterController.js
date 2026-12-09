import { createHash } from "node:crypto";
import { getPublicStoreDetails, resolveWelcomeOfferPerk } from "../service/storeSettingsService.js";
import { renderBrandedEmail, sendTransactionalEmail } from "../service/emailService.js";
import { subscribeToNewsletter } from "../service/newsletterService.js";

export const subscribeToNewsletterController = async (req, res, next) => {
  const { source = "website", perkId, offerRevision } = req.validatedBody;
  const email = req.validatedBody.email.trim().toLowerCase();
  let welcomePerk = null;

  try {
    if (source === "welcome") welcomePerk = await resolveWelcomeOfferPerk(perkId, offerRevision);
    await subscribeToNewsletter(email, {
      source,
      perkCode: welcomePerk?.code || "",
      offerRevision: source === "welcome" ? offerRevision : undefined,
    });
    if (welcomePerk) {
      res.cookie("nishree-welcome-offer-claim", String(offerRevision), {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 400 * 24 * 60 * 60 * 1000,
        path: "/",
      });
    }
  } catch (error) {
    return next(error);
  }

  let notificationWarning = "";
  if (welcomePerk) {
    try {
      await sendTransactionalEmail({
        to: email,
        subject: "Your Nishree Attire welcome offer",
        text: `Welcome to Nishree Attire.\n\nYour selected offer: ${welcomePerk.title}\nUse this code at checkout: ${welcomePerk.code}\n\nCoupon terms and eligibility apply.`,
        html: renderBrandedEmail({
          title: "Your welcome offer is ready",
          preheader: "A little welcome from Nishree Attire.",
          body: `Your selected offer: ${welcomePerk.title}\nUse this code at checkout: ${welcomePerk.code}\nCoupon terms and eligibility apply.`,
        }),
        idempotencyKey: `welcome-offer-${createHash("sha256").update(`${email}:${welcomePerk.code}`).digest("hex")}`,
      });
    } catch {
      notificationWarning = "Your code is ready below, but we could not email it.";
    }
  }

  try {
    const { supportEmail } = await getPublicStoreDetails();
    if (!supportEmail) {
      const error = new Error("Newsletter notifications are not configured for this store.");
      error.statusCode = 503;
      throw error;
    }

    const subscriptionDetails = welcomePerk
      ? `A visitor claimed a Nishree Attire welcome offer.\n\nEmail: ${email}\nOffer: ${welcomePerk.title}\nCode: ${welcomePerk.code}\nConsent: explicitly accepted on the website.`
      : `A visitor subscribed to Nishree Attire email updates.\n\nEmail: ${email}\nConsent: explicitly accepted on the website.`;
    await sendTransactionalEmail({
      to: supportEmail,
      replyTo: email,
      subject: welcomePerk ? "New Nishree Attire welcome offer claim" : "New Nishree Attire newsletter subscriber",
      text: subscriptionDetails,
      html: renderBrandedEmail({
        title: welcomePerk ? "A welcome offer was claimed" : "A new reader joined the list",
        preheader: welcomePerk ? "A visitor claimed a Nishree Attire welcome offer." : "A visitor subscribed to Nishree Attire email updates.",
        body: subscriptionDetails,
      }),
      idempotencyKey: `${source === "welcome" ? `newsletter-welcome-${offerRevision}` : "newsletter"}-${createHash("sha256").update(email).digest("hex")}`,
    });
  } catch (error) {
    if (source === "welcome") {
      notificationWarning = [
        notificationWarning,
        "The store team could not be notified.",
      ].filter(Boolean).join(" ");
    } else {
      if (error.code === "RESEND_CONFIG_MISSING") {
        error.statusCode = 503;
        error.message = "Your subscription was saved, but email notification is not configured for this store.";
      } else {
        error.statusCode = 503;
        error.message = "Your subscription was saved, but the store team could not be notified. Please try again later.";
      }
      return next(error);
    }
  }

  return res.status(200).json({
    success: true,
    message: welcomePerk
      ? "Thanks for joining Nishree Attire. Your offer is ready."
      : "You are subscribed to Nishree Attire updates.",
    ...(welcomePerk ? { perkCode: welcomePerk.code } : {}),
    ...(notificationWarning ? { notificationWarning } : {}),
  });
};
