import express from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import { aiChatLimiter } from "../middleware/rateLimitMiddleware.js";
import {
  deleteAiConversation,
  getAiConversation,
  listAiConversations,
  postAiChat,
} from "../controllers/aiController.js";

const router = express.Router();

// Any authenticated user (farmer or buyer) can access only their own AI chats
router.use(requireAuth);

router.post("/chat", aiChatLimiter, postAiChat);
router.get("/conversations", listAiConversations);
router.get("/conversations/:id", getAiConversation);
router.delete("/conversations/:id", deleteAiConversation);

export default router;
