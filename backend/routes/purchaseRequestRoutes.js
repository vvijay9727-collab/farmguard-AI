import { Router } from "express";
import {
  acceptPurchaseRequest,
  cancelPurchaseRequest,
  counterOfferPurchaseRequest,
  createPurchaseRequest,
  getPurchaseRequestById,
  listMyPurchaseRequests,
  rejectPurchaseRequest,
} from "../controllers/purchaseRequestController.js";
import { requireAuth, requireRole } from "../middleware/authMiddleware.js";

const router = Router();

router.use(requireAuth, requireRole("farmer", "buyer"));

router.post("/", requireRole("buyer"), createPurchaseRequest);
router.get("/", listMyPurchaseRequests);
router.get("/:id", getPurchaseRequestById);
router.post("/:id/counter", counterOfferPurchaseRequest);
router.post("/:id/accept", acceptPurchaseRequest);
router.post("/:id/reject", requireRole("farmer"), rejectPurchaseRequest);
router.post("/:id/cancel", requireRole("buyer"), cancelPurchaseRequest);

export default router;
