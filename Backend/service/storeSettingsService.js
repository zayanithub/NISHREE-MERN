import StoreSettings from "../models/StoreSettings.js";
import Coupon from "../models/Coupon.js";
import { COD_ORDER_LIMIT, RETURN_EXCHANGE_WINDOW_DAYS } from "./businessPolicy.js";

export const defaultStoreDetails = Object.freeze({
  storeName: "Nishree Attire",
  supportEmail: "info.nishree@gmail.com",
  supportPhone: "9344901028",
  businessAddress: "44/41, Pillaiyar Kovil 1st Street, Mambakkam, Chennai, Tamil Nadu 600127, India.",
  whatsappNumber: "919344901028",
  whatsappUrl: "https://wa.me/919344901028/?text=Hi,%20Can%20you%20send%20details%20about%20your%20products",
  instagramUrl: "https://www.instagram.com/nishree_fashions/",
  facebookUrl: "https://www.facebook.com/share/19KgfTEgdN/",
});

export const defaultStorePolicies = Object.freeze({
  terms: Object.freeze({
    content: `NISHREE ATTIRE
Managed by: Trerasa P
Website: https://nishree.in/

1. Introduction
Welcome to NISHREE ATTIRE. These Terms and Conditions govern your access to and use of our website and the purchase of products offered through it. By accessing our website or placing an order, you agree to comply with these terms.

2. Products and Services
NISHREE ATTIRE offers apparel, clothing and related fashion products through its website. We make reasonable efforts to display accurate product descriptions, images, sizes, colours and prices. However, slight variations in colour, appearance or measurements may occur due to screen settings and manufacturing differences.

3. Pricing and Payments
All product prices are displayed in Indian Rupees (INR), unless otherwise stated. Prices and product availability may change without prior notice. Payments must be completed through the available payment options on our website.

4. Order Confirmation
An order is considered confirmed once payment is successfully received and an order confirmation is generated. NISHREE ATTIRE reserves the right to cancel an order in cases of incorrect pricing, stock unavailability, suspected fraudulent activity or technical errors.

5. Shipping and Delivery
Orders will be processed and shipped to the address provided by the customer during checkout. Delivery timelines are estimates and may vary depending on the delivery location, courier availability and unforeseen circumstances.

6. Returns, Exchanges and Refunds
Customers are requested to review our Return and Refund Policy before placing an order. Eligible returns, exchanges and refunds will be processed in accordance with the conditions specified in that policy.

7. Customer Responsibilities
Customers must provide accurate contact details, billing information and delivery addresses while placing orders. NISHREE ATTIRE shall not be responsible for delivery failures caused by incorrect or incomplete information provided by customers.

8. Intellectual Property
All website content, including logos, product images, descriptions, graphics, designs and other materials, belongs to NISHREE ATTIRE or its respective owners. Reproduction or commercial use without prior written permission is prohibited.

9. Limitation of Liability
NISHREE ATTIRE shall not be liable for indirect, incidental or consequential losses arising from the use of the website or delays caused by circumstances beyond our reasonable control.

10. Privacy
Customer information is collected and processed in accordance with our Privacy Policy. We take reasonable measures to protect personal information shared with us.

11. Changes to Terms
NISHREE ATTIRE reserves the right to modify these Terms and Conditions at any time. Updated terms will be published on this website and will become effective upon publication.

12. Governing Law
These Terms and Conditions shall be governed by the laws of India. Any disputes shall be subject to the jurisdiction of the competent courts in Chennai, Tamil Nadu.

13. Contact Information
NISHREE ATTIRE – Trerasa P
Email: info.nishree@gmail.com
Phone: 9344901028
Address: 44/41, Pillaiyar Kovil 1st Street, Mambakkam, Chennai, Tamil Nadu 600127, India.`,
    isPublished: true,
  }),
  privacy: Object.freeze({
    content: `NISHREE ATTIRE – Managed by Trerasa P
Website: https://nishree.in/

1. Introduction
NISHREE ATTIRE respects the privacy of its customers and is committed to protecting their personal information. This Privacy Policy explains how we collect, use, store and protect information when customers visit our website or purchase our products.

2. Information We Collect
We may collect the following information:
- Full name
- Mobile number
- Email address
- Billing and shipping address
- Order and transaction details
- Product preferences and purchase history
- Information provided through customer support communications
- Technical information such as IP address, browser type and website usage data.

3. How We Use Your Information
Customer information may be used for:
- Processing and fulfilling orders.
- Arranging product delivery and shipping.
- Sending order confirmations and transaction updates.
- Responding to customer enquiries and complaints.
- Processing eligible returns, exchanges and refunds.
- Improving our products, website and customer experience.
- Preventing fraudulent transactions and maintaining website security.
- Complying with applicable legal and regulatory requirements.

4. Payment Information
Payments made through our website may be processed by authorised third-party payment service providers. NISHREE ATTIRE does not intend to store customers' complete debit card, credit card or banking credentials on its own systems.

5. Sharing of Information
We may share relevant customer information with trusted third parties when necessary, including:
- Payment gateway providers for transaction processing.
- Logistics and courier partners for product delivery.
- Technology and website service providers.
- Government authorities or law enforcement agencies where legally required.

We do not sell customers' personal information to third parties.

6. Cookies and Tracking Technologies
Our website may use cookies and similar technologies to improve website functionality, understand visitor behaviour and provide a better browsing experience. Customers can manage cookies through their browser settings.

7. Data Security
We take reasonable technical and organisational measures to protect personal information against unauthorised access, disclosure, alteration or destruction. However, no internet-based transmission or storage system can be guaranteed to be completely secure.

8. Data Retention
Customer information is retained only for as long as necessary to fulfil the purposes described in this policy, including order processing, customer support, legal compliance and dispute resolution.

9. Customer Rights
Customers may request access to, correction of or deletion of their personal information, subject to applicable legal and regulatory requirements.

10. Third-Party Websites
Our website may contain links to third-party websites. NISHREE ATTIRE is not responsible for the privacy practices or content of external websites.

11. Changes to This Privacy Policy
We may update this Privacy Policy from time to time. Any changes will be published on our website.

12. Contact Us
NISHREE ATTIRE – Trerasa P
Email: info.nishree@gmail.com
Phone: 9344901028
Address: 44/41, Pillaiyar Kovil 1st Street, Mambakkam, Chennai, Tamil Nadu 600127, India.`,
    isPublished: true,
  }),
  returns: Object.freeze({
    content: `NISHREE ATTIRE – Managed by Trerasa P
Website: https://nishree.in/

1. Overview
At NISHREE ATTIRE, we strive to provide quality clothing and a satisfactory shopping experience. We understand that customers may occasionally need to return or exchange purchased products. This policy explains the conditions and procedures applicable to returns, exchanges and refunds.

2. Return Eligibility
Customers may request a return within 7 days of receiving the product, subject to the following conditions:
- The product must be unused, unworn, unwashed and undamaged.
- Original tags, labels and packaging must be intact.
- The product must be returned in its original condition.
- Proof of purchase or order confirmation must be provided.

Products that do not satisfy these conditions may not be eligible for return.

3. Non-Returnable Products
Returns may not be accepted for:
- Products that have been worn, washed or used.
- Products damaged due to customer negligence or improper handling.
- Products returned without original tags or packaging.
- Items specifically marked as non-returnable or final sale.

4. Damaged, Defective or Incorrect Products
If a customer receives a damaged, defective or incorrect product, they must contact us within 48 hours of delivery with the order details and supporting photographs or videos.

After verification, NISHREE ATTIRE may offer an appropriate replacement, exchange or refund, depending on the circumstances and product availability.

5. Exchange Policy
Customers may request an exchange for an eligible product, subject to stock availability and the return conditions mentioned above.

Size or colour exchanges may be accommodated wherever the requested alternative is available.

6. Refund Policy
Refunds will be considered for eligible returned products after inspection and approval.

Once approved, refunds will be initiated to the original payment method wherever possible. The time taken for the amount to reflect in the customer's account may depend on the payment service provider or bank.

Shipping charges, if applicable, may be non-refundable unless the return is due to an error attributable to NISHREE ATTIRE.

7. Cancellation Policy
Customers may request order cancellation before the order has been dispatched. Once an order has been shipped, cancellation may not be possible and the customer will need to follow the applicable return procedure.

8. Return Shipping
Customers may be responsible for return shipping charges for change-of-mind returns. In cases involving damaged, defective or incorrect products, return arrangements will be communicated by our customer support team.

9. How to Request a Return or Refund
To initiate a return, exchange or refund request, customers must contact us with:
- Order ID or order confirmation.
- Registered customer name and mobile number.
- Reason for the return or exchange.
- Supporting photographs or videos, wherever applicable.

Our team will review the request and provide further instructions.

10. Contact Information
NISHREE ATTIRE – Trerasa P
Email: info.nishree@gmail.com
Phone: 9344901028
Address: 44/41, Pillaiyar Kovil 1st Street, Mambakkam, Chennai, Tamil Nadu 600127, India.`,
    isPublished: true,
  }),
  shipping: Object.freeze({
    content: `NISHREE ATTIRE – Managed by Trerasa P
Website: https://nishree.in/

1. Introduction
NISHREE ATTIRE is committed to delivering purchased products to customers in a safe and timely manner. This Shipping and Delivery Policy explains our order processing, shipping and delivery procedures.

2. Order Processing
Orders placed through https://nishree.in/ will be processed after successful payment confirmation.

Orders are generally processed within 1–3 business days, excluding Sundays and public holidays.

During promotional periods, festivals or high-demand seasons, order processing may take additional time.

3. Shipping Locations
NISHREE ATTIRE aims to deliver products to serviceable locations across India, subject to courier partner availability and delivery restrictions.

The availability of delivery to a particular location will be confirmed during checkout.

4. Delivery Timelines
Estimated delivery timelines generally range from 5–10 business days after dispatch, depending on the customer's location and courier service availability.

Delivery timelines are estimates and may vary due to:
- Customer delivery location.
- Courier partner operations.
- Weather conditions or natural events.
- Public holidays and regional restrictions.
- Other unforeseen circumstances.

5. Shipping Charges
Applicable shipping charges, if any, will be displayed during checkout before the customer completes the payment.

Any applicable shipping fee will be communicated transparently before order confirmation.

6. Order Tracking
Where tracking facilities are available, customers may receive shipment tracking details through their registered email address or mobile number.

Customers can use the tracking information to monitor their order status.

7. Incorrect Delivery Address
Customers are responsible for providing accurate and complete shipping information while placing an order.

NISHREE ATTIRE will not be responsible for delivery delays or failures resulting from incorrect or incomplete addresses or contact details supplied by customers.

8. Delayed or Undelivered Orders
If an order is delayed beyond the estimated delivery period or is not delivered, customers are requested to contact our support team.

We will coordinate with the relevant courier partner and provide reasonable assistance in resolving the issue.

9. Damaged Packages
Customers are advised to inspect the package upon delivery. If the product is damaged, defective or incorrect, customers should notify us within 48 hours of receiving the order, along with supporting photographs or videos.

Such requests will be reviewed in accordance with our Return and Refund Policy.

10. Delivery Confirmation
An order will be considered delivered once the courier partner confirms successful delivery to the shipping address or authorised recipient.

11. Contact Information
NISHREE ATTIRE – Trerasa P
Email: info.nishree@gmail.com
Phone: 9344901028
Address: 44/41, Pillaiyar Kovil 1st Street, Mambakkam, Chennai, Tamil Nadu 600127, India.`,
    isPublished: true,
  }),
});

export const defaultCountdownSaleBanner = Object.freeze({
  enabled: false,
  title: "",
  message: "",
  endsAt: "",
  endedMessage: "This offer has ended.",
  code: "",
  actionLabel: "",
  actionHref: "",
});

export const defaultWelcomeOfferModal = Object.freeze({
  enabled: false,
  openAfterMs: 5000,
  scrollTriggerEnabled: true,
  scrollDepthPercent: 30,
  secondPageTriggerEnabled: true,
  exitIntentTriggerEnabled: true,
  frequencyDays: 7,
  firstTimeBuyersOnly: true,
  title: "A little welcome, from us",
  description: "Join our list and choose a first-order offer.",
  image: "/homepage-images/hero-traditional-portrait.webp",
  perks: [],
  revision: 1,
});

const previousDefaultPolicyContent = {
  terms: "",
  privacy: "",
  returns: "A return or exchange may be requested within 5 days of the purchase date. Every request is reviewed and must be approved before it is processed. For a damaged or defective item, please send photographs of the issue to us on WhatsApp so the team can review them.",
  shipping: "The public catalogue does not publish a delivery-time estimate or a shipping-fee schedule. The shipping charge recorded for an order is shown in its checkout summary. Please contact the store before placing an order if you need the dispatch or delivery details confirmed.",
};

const publicFields = (settings = {}) => {
  const configured = settings || {};
  return {
    ...defaultStoreDetails,
    storeName: configured.storeName || defaultStoreDetails.storeName,
    supportEmail: configured.supportEmail || defaultStoreDetails.supportEmail,
    supportPhone: configured.supportPhone || defaultStoreDetails.supportPhone,
    businessAddress: configured.businessAddress || defaultStoreDetails.businessAddress,
    whatsappNumber: configured.whatsappNumber || defaultStoreDetails.whatsappNumber,
    whatsappUrl: configured.whatsappUrl || defaultStoreDetails.whatsappUrl,
    instagramUrl: configured.instagramUrl || defaultStoreDetails.instagramUrl,
    facebookUrl: configured.facebookUrl || defaultStoreDetails.facebookUrl,
    policies: Object.fromEntries(
      Object.entries(defaultStorePolicies).map(([key, fallback]) => [
        key,
        configured.policies?.[key]?.content === previousDefaultPolicyContent[key]
          ? fallback
          : {
            content: configured.policies?.[key]?.content ?? fallback.content,
            isPublished: configured.policies?.[key]?.isPublished ?? fallback.isPublished,
          },
      ])
    ),
    countdownSaleBanner: {
      ...defaultCountdownSaleBanner,
      ...(configured.countdownSaleBanner || {}),
    },
    codLimit: COD_ORDER_LIMIT,
    returnWindowDays: RETURN_EXCHANGE_WINDOW_DAYS,
    exchangeWindowDays: RETURN_EXCHANGE_WINDOW_DAYS,
  };
};

const availableCouponsForIds = async (ids) => {
  const couponIds = [...new Set((ids || []).map(String).filter((id) => /^[a-f\d]{24}$/i.test(id)))];
  if (!couponIds.length) return [];
  const now = new Date();
  return Coupon.find({
    _id: { $in: couponIds },
    isActive: true,
    startsAt: { $lte: now },
    expiresAt: { $gt: now },
    $or: [
      { usageLimit: null },
      { $expr: { $lt: [{ $ifNull: ["$usageCount", 0] }, "$usageLimit"] } },
    ],
  }).select("_id code").lean();
};

const adminWelcomeOffer = (settings) => ({
  ...defaultWelcomeOfferModal,
  ...(settings?.welcomeOfferModal || {}),
  openAfterMs: settings?.welcomeOfferModal?.openAfterMs >= 1000
    ? settings.welcomeOfferModal.openAfterMs
    : defaultWelcomeOfferModal.openAfterMs,
  perks: (settings?.welcomeOfferModal?.perks || []).map((perk) => ({
    couponId: String(perk.couponId),
    title: perk.title,
    detail: perk.detail,
  })),
});

export const getPublicStoreDetails = async () => {
  const settings = await StoreSettings.findOne({ key: "main" }).lean();
  const details = publicFields(settings);
  const welcomeOffer = adminWelcomeOffer(settings);
  const availableCoupons = await availableCouponsForIds(welcomeOffer.perks.map((perk) => perk.couponId));
  const availableCouponIds = new Set(availableCoupons.map((coupon) => String(coupon._id)));
  const perks = welcomeOffer.perks
    .filter((perk) => availableCouponIds.has(perk.couponId))
    .map((perk) => ({ id: perk.couponId, title: perk.title, detail: perk.detail }));

  return {
    ...details,
    welcomeOfferModal: {
      enabled: welcomeOffer.enabled && perks.length > 0,
      openAfterMs: welcomeOffer.openAfterMs,
      scrollTriggerEnabled: welcomeOffer.scrollTriggerEnabled,
      scrollDepthPercent: welcomeOffer.scrollDepthPercent,
      secondPageTriggerEnabled: welcomeOffer.secondPageTriggerEnabled,
      exitIntentTriggerEnabled: welcomeOffer.exitIntentTriggerEnabled,
      frequencyDays: welcomeOffer.frequencyDays,
      firstTimeBuyersOnly: welcomeOffer.firstTimeBuyersOnly,
      title: welcomeOffer.title,
      description: welcomeOffer.description,
      image: welcomeOffer.image,
      perks,
      revision: welcomeOffer.revision,
    },
  };
};

const adminFields = (settings) => ({
  ...publicFields(settings),
  welcomeOfferModal: adminWelcomeOffer(settings),
});

export const getAdminStoreDetails = async () => {
  const settings = await StoreSettings.findOne({ key: "main" }).lean();
  return adminFields(settings);
};

export const resolveWelcomeOfferPerk = async (perkId, offerRevision) => {
  const settings = await StoreSettings.findOne({ key: "main" }).lean();
  const welcomeOffer = adminWelcomeOffer(settings);
  if (Number(offerRevision) !== Number(welcomeOffer.revision)) {
    const error = new Error("This welcome offer has changed. Refresh the page and choose an available offer.");
    error.statusCode = 409;
    throw error;
  }
  if (!welcomeOffer.enabled) {
    const error = new Error("The welcome offer is no longer available.");
    error.statusCode = 400;
    throw error;
  }

  const perk = welcomeOffer.perks.find((item) => item.couponId === String(perkId));
  if (!perk) {
    const error = new Error("Choose a currently available welcome offer.");
    error.statusCode = 400;
    throw error;
  }

  const [coupon] = await availableCouponsForIds([perk.couponId]);
  if (!coupon) {
    const error = new Error("This welcome offer has expired or reached its usage limit.");
    error.statusCode = 400;
    throw error;
  }
  return { code: coupon.code, title: perk.title };
};

export const updateStoreDetails = async (body, adminId) => {
  if (body.welcomeOfferModal?.enabled) {
    const requestedIds = body.welcomeOfferModal.perks.map((perk) => perk.couponId);
    const validCoupons = await availableCouponsForIds(requestedIds);
    if (validCoupons.length !== new Set(requestedIds).size) {
      const error = new Error("Every published welcome offer must use a unique, currently active coupon.");
      error.statusCode = 400;
      throw error;
    }
  }

  const update = { ...body, updatedBy: adminId };
  if (body.welcomeOfferModal) {
    const previousSettings = await StoreSettings.findOne({ key: "main" }).lean();
    const previousOffer = adminWelcomeOffer(previousSettings);
    const campaignDetails = ({ enabled, title, description, image, perks }) => JSON.stringify({
      enabled,
      title,
      description,
      image,
      perks: perks.map(({ couponId, title: perkTitle, detail }) => ({ couponId, title: perkTitle, detail })),
    });
    const campaignChanged = campaignDetails(body.welcomeOfferModal) !== campaignDetails(previousOffer);
    update.welcomeOfferModal = {
      ...body.welcomeOfferModal,
      revision: campaignChanged
        ? Math.max(Date.now(), Number(previousOffer.revision || 0) + 1)
        : previousOffer.revision,
    };
  }

  const settings = await StoreSettings.findOneAndUpdate(
    { key: "main" },
    { $set: update },
    { returnDocument: "after", upsert: true, runValidators: true, setDefaultsOnInsert: true },
  ).lean();
  return adminFields(settings);
};
