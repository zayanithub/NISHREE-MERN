import { Router } from "express";
import {
  phonepeWebhookController,
} from "../controllers/phonepeWebhookController.js";

const router = Router();

router.post("/", phonepeWebhookController);

export default router;
