import { Router } from "express";
import {
  compareMarketplaceProducts,
  getMarketplaceProduct,
  listMarketplaceProducts,
} from "../controllers/marketplaceController.js";
import { requireAuth, requireRole } from "../middleware/authMiddleware.js";

const router = Router();

// All buyer marketplace endpoints are strictly restricted to authenticated buyers.
router.use(requireAuth, requireRole("buyer"));

router.get("/products", listMarketplaceProducts);
router.get("/products/:id", getMarketplaceProduct);
router.get("/compare", compareMarketplaceProducts);

export default router;
