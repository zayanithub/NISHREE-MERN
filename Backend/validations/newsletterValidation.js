import { z } from "zod";

export const newsletterSubscriptionSchema = z
  .object({
    email: z.string().trim().email("Enter a valid email address.").max(254),
    consent: z.literal(true, {
      error: "Please consent to receive email updates.",
    }),
    source: z.enum(["website", "welcome"]).optional(),
    perkId: z.string().trim().regex(/^[a-f\d]{24}$/i, "Choose a valid welcome offer.").optional(),
    offerRevision: z.number().int().min(1).optional(),
  })
  .strict()
  .superRefine((subscription, context) => {
    if (subscription.source === "welcome" && !subscription.perkId) {
      context.addIssue({ code: "custom", path: ["perkId"], message: "Choose a welcome offer." });
    }
    if (subscription.source === "welcome" && !subscription.offerRevision) {
      context.addIssue({ code: "custom", path: ["offerRevision"], message: "Refresh the page to load the current welcome offer." });
    }
    if (subscription.source !== "welcome" && (subscription.perkId || subscription.offerRevision)) {
      context.addIssue({ code: "custom", path: ["perkId"], message: "A welcome offer can only be claimed through the welcome form." });
    }
  });
