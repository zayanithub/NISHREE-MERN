import { Router } from "express";

import {
  createPhonePePaymentOrderController,
  verifyPhonePePaymentStatusController,
} from "../controllers/paymentController.js";

import authMiddleware from "../middlewares/authMiddleware.js";

const router = Router();

/*
|--------------------------------------------------------------------------
| Customer Payment Routes
|--------------------------------------------------------------------------
|
| All payment endpoints require a valid customer JWT.
| Payment ownership is checked by the service.
|
*/

router.use(authMiddleware);

router.post(
  "/phonepe/order",
  createPhonePePaymentOrderController
);

router.get(
  "/phonepe/:paymentId/status",
  verifyPhonePePaymentStatusController
);

export default router;