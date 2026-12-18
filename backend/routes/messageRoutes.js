import { Router } from "express";
import {
  listConversationMessages,
  listMyConversations,
  markConversationRead,
  sendMessage,
} from "../controllers/messageController.js";
import { requireAuth, requireRole } from "../middleware/authMiddleware.js";
import { messageSendLimiter } from "../middleware/rateLimitMiddleware.js";

const router = Router();

router.use(requireAuth, requireRole("farmer", "buyer"));

router.get("/conversations", listMyConversations);
router.get("/conversation/:id", listConversationMessages);
router.patch("/conversation/:id/read", markConversationRead);
router.post("/", messageSendLimiter, sendMessage);

export default router;
