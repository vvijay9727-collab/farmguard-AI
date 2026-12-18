import { Router } from "express";
import {
  analyzePlantDisease,
  deleteDiseaseReport,
  getDiseaseReport,
  getDiseaseReportImage,
  listDiseaseHistory,
} from "../controllers/diseaseController.js";
import { requireAuth, requireRole } from "../middleware/authMiddleware.js";
import { uploadDiseaseImage } from "../middleware/diseaseUploadMiddleware.js";
import { diseaseLimiter } from "../middleware/rateLimitMiddleware.js";

const router = Router();

// Strictly farmer-only (buyers receive 403)
router.use(requireAuth, requireRole("farmer"));

router.post("/analyze", diseaseLimiter, uploadDiseaseImage, analyzePlantDisease);
router.get("/history", listDiseaseHistory);
router.get("/:id", getDiseaseReport);
router.get("/:id/image", getDiseaseReportImage);
router.delete("/:id", deleteDiseaseReport);

export default router;
