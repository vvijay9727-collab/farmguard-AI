import { Router } from "express";
import {
  getVoiceConfig,
  handleVoiceSimulatorStep,
  handleVoiceStatusWebhook,
  handleVoiceWebhook,
} from "../controllers/voiceController.js";
import { requireAuth, requireRole } from "../middleware/authMiddleware.js";
import { voiceWebhookLimiter } from "../middleware/rateLimitMiddleware.js";

const router = Router();

// Telephony provider webhooks (authenticated via VOICE_WEBHOOK_SECRET, rate-limited per caller number)
router.post("/webhook", voiceWebhookLimiter, handleVoiceWebhook);
router.post("/status", voiceWebhookLimiter, handleVoiceStatusWebhook);

// Logged-in configuration check (two roles only)
router.get("/config", requireAuth, requireRole("farmer", "buyer"), getVoiceConfig);

// Dev-only interactive simulator for logged-in farmers (gated by NODE_ENV !== production & VOICE_SIMULATOR=true)
router.post(
  "/simulator",
  requireAuth,
  requireRole("farmer"),
  voiceWebhookLimiter,
  handleVoiceSimulatorStep
);

export default router;
