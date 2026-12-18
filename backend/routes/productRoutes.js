import { Router } from "express";
import {
  createProduct,
  deleteMyProduct,
  getMyProduct,
  listMyProducts,
  updateMyProduct,
  updateProductAvailability,
  updateProductPrice,
  updateProductQuantity,
  uploadStandaloneProductImages,
} from "../controllers/productController.js";
import { requireAuth, requireRole } from "../middleware/authMiddleware.js";
import { idempotencyGuard } from "../middleware/idempotencyMiddleware.js";
import { uploadProductImages } from "../middleware/uploadMiddleware.js";

const router = Router();

// All product management routes are restricted strictly to authenticated farmers.
router.use(requireAuth, requireRole("farmer"));

router.post("/upload-images", idempotencyGuard, uploadProductImages, uploadStandaloneProductImages);
router.post("/", idempotencyGuard, uploadProductImages, createProduct);
router.get("/", listMyProducts);
router.get("/:id", getMyProduct);
router.put("/:id", uploadProductImages, updateMyProduct);
router.patch("/:id", uploadProductImages, updateMyProduct);
router.patch("/:id/quantity", updateProductQuantity);
router.patch("/:id/price", updateProductPrice);
router.patch("/:id/availability", updateProductAvailability);
router.delete("/:id", deleteMyProduct);

export default router;
