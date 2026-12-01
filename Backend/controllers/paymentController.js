import {
  createPhonePePaymentOrder as createPhonePePaymentOrderService,
  verifyPhonePePaymentStatus as verifyPhonePePaymentStatusService,
} from "../service/phonepePaymentService.js";

/*
|--------------------------------------------------------------------------
| Customer Authentication Helper
|--------------------------------------------------------------------------
*/

const requireCustomer = (req, res) => {
  const userId = req.auth?.userId;

  if (
    !userId ||
    req.auth?.accountType !== "user"
  ) {
    res.status(401).json({
      success: false,
      code: "CUSTOMER_AUTHENTICATION_REQUIRED",
      message: "Customer authentication required.",
    });

    return null;
  }

  return userId;
};

/*
|--------------------------------------------------------------------------
| Request Body Validation Helper
|--------------------------------------------------------------------------
*/

const hasOnlyAllowedFields = (
  body,
  allowedFields
) => {
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    return false;
  }

  const keys = Object.keys(body);

  return (
    keys.length > 0 &&
    keys.every((key) => allowedFields.includes(key))
  );
};

export const createPhonePePaymentOrderController = async (
  req,
  res,
  next
) => {
  try {
    const userId = requireCustomer(req, res);
    if (!userId) return;

    const body = req.validatedBody ?? req.body;
    if (
      !hasOnlyAllowedFields(body, ["orderId"]) ||
      typeof body.orderId !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Request body must contain only a valid orderId.",
      });
    }

    const result = await createPhonePePaymentOrderService(
      userId,
      body.orderId,
      req.get("Idempotency-Key")
    );

    return res.status(201).json({
      success: true,
      message: "PhonePe checkout initialized successfully.",
      ...result,
    });
  } catch (error) {
    return next(error);
  }
};

export const verifyPhonePePaymentStatusController = async (
  req,
  res,
  next
) => {
  try {
    const userId = requireCustomer(req, res);
    if (!userId) return;

    const result = await verifyPhonePePaymentStatusService(
      userId,
      req.params.paymentId
    );

    return res.status(200).json({
      success: true,
      message: "PhonePe payment status verified.",
      ...result,
    });
  } catch (error) {
    return next(error);
  }
};