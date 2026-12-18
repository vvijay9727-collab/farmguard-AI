import { Router } from "express";
import {
  cancelOrder,
  confirmCollectionDetails,
  getOrderById,
  listMyOrders,
  markOrderPaymentByFarmer,
  proposeCollectionDetails,
  updateOrderContactConsent,
  updateOrderStatus,
} from "../controllers/orderController.js";
import { requireAuth, requireRole } from "../middleware/authMiddleware.js";

const router = Router();

router.use(requireAuth, requireRole("farmer", "buyer"));

router.get("/", listMyOrders);
router.get("/:id", getOrderById);
router.patch("/:id/status", requireRole("farmer"), updateOrderStatus);
router.post("/:id/cancel", cancelOrder);
router.patch("/:id/payment", requireRole("farmer"), markOrderPaymentByFarmer);
router.patch("/:id/contact-consent", updateOrderContactConsent);
router.put("/:id/collection", proposeCollectionDetails);
router.post("/:id/collection/confirm", confirmCollectionDetails);

export default router;
