import { Router } from "express";
import {
  approveRequirementResponse,
  closeMyBuyerRequirement,
  createBuyerRequirement,
  getBuyerRequirementResponses,
  getOpenRequirementForFarmer,
  listMyBuyerRequirements,
  listMyRequirementResponses,
  listOpenBuyerRequirements,
  rejectRequirementResponse,
  respondToRequirement,
  updateMyBuyerRequirement,
  withdrawMyRequirementResponse,
} from "../controllers/requirementController.js";
import { requireAuth, requireRole } from "../middleware/authMiddleware.js";

const router = Router();

router.use(requireAuth, requireRole("farmer", "buyer"));

// Farmer routes (must come before /:id wildcard-style routes)
router.get("/open", requireRole("farmer"), listOpenBuyerRequirements);
router.get("/open/:id", requireRole("farmer"), getOpenRequirementForFarmer);
router.get("/responses/mine", requireRole("farmer"), listMyRequirementResponses);
router.post("/:id/respond", requireRole("farmer"), respondToRequirement);
router.post(
  "/responses/:responseId/withdraw",
  requireRole("farmer"),
  withdrawMyRequirementResponse
);

// Buyer routes
router.post("/", requireRole("buyer"), createBuyerRequirement);
router.get("/mine", requireRole("buyer"), listMyBuyerRequirements);
router.put("/:id", requireRole("buyer"), updateMyBuyerRequirement);
router.patch("/:id", requireRole("buyer"), updateMyBuyerRequirement);
router.post("/:id/close", requireRole("buyer"), closeMyBuyerRequirement);
router.get("/:id/responses", requireRole("buyer"), getBuyerRequirementResponses);
router.post(
  "/responses/:responseId/approve",
  requireRole("buyer"),
  approveRequirementResponse
);
router.post(
  "/responses/:responseId/reject",
  requireRole("buyer"),
  rejectRequirementResponse
);

export default router;
