import { Router } from "express";
import {
  getSmsConfigurationStatus,
  getUnreadNotificationCount,
  listMyNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from "../controllers/notificationController.js";
import { requireAuth, requireRole } from "../middleware/authMiddleware.js";
import { handleSmsDeliveryWebhook } from "../services/sms/index.js";

const router = Router();

// Provider delivery receipt webhook (never requires user JWT; verifies provider secret/signature)
router.post("/sms-webhook", handleSmsDeliveryWebhook);

router.use(requireAuth, requireRole("farmer", "buyer"));

router.get("/", listMyNotifications);
router.get("/unread-count", getUnreadNotificationCount);
router.get("/sms-status", getSmsConfigurationStatus);
router.patch("/read-all", markAllNotificationsAsRead);
router.patch("/:id/read", markNotificationAsRead);

export default router;
