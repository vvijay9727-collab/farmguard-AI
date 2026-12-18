import { Router } from "express";
import {
  createCrop,
  deleteMyCrop,
  getMyCrop,
  listMyCrops,
  updateMyCrop,
} from "../controllers/cropController.js";
import { requireAuth, requireRole } from "../middleware/authMiddleware.js";
import { idempotencyGuard } from "../middleware/idempotencyMiddleware.js";

const router = Router();

// All crop routes are restricted strictly to authenticated farmers.
router.use(requireAuth, requireRole("farmer"));

router.post("/", idempotencyGuard, createCrop);
router.get("/", listMyCrops);
router.get("/:id", getMyCrop);
router.put("/:id", updateMyCrop);
router.patch("/:id", updateMyCrop);
router.delete("/:id", deleteMyCrop);

export default router;
