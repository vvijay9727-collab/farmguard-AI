import { Router } from "express";
import {
  createFarm,
  deleteMyFarm,
  getMyFarm,
  listMyFarms,
  updateMyFarm,
} from "../controllers/farmController.js";
import { requireAuth, requireRole } from "../middleware/authMiddleware.js";
import { idempotencyGuard } from "../middleware/idempotencyMiddleware.js";

const router = Router();

// All farm routes are restricted strictly to authenticated farmers.
router.use(requireAuth, requireRole("farmer"));

router.post("/", idempotencyGuard, createFarm);
router.get("/", listMyFarms);
router.get("/:id", getMyFarm);
router.put("/:id", updateMyFarm);
router.patch("/:id", updateMyFarm);
router.delete("/:id", deleteMyFarm);

export default router;
