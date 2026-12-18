import { Router } from "express";
import {
  getMe,
  login,
  register,
  setPhonePin,
  updateProfile,
} from "../controllers/authController.js";
import { requireAuth, requireRole } from "../middleware/authMiddleware.js";
import { loginLimiter, registerLimiter } from "../middleware/rateLimitMiddleware.js";

const router = Router();

router.post("/register", registerLimiter, register);
router.post("/login", loginLimiter, login);
router.get("/me", requireAuth, getMe);
router.put("/update-profile", requireAuth, updateProfile);
router.patch("/update-profile", requireAuth, updateProfile);
router.post("/phone-pin", requireAuth, requireRole("farmer"), setPhonePin);

// Role-scoped verification endpoints for Farmer and Buyer portals
router.get("/farmer-access", requireAuth, requireRole("farmer"), (req, res) => {
  res.status(200).json({
    role: "farmer",
    user: req.user.toSafeJSON(),
  });
});

router.get("/buyer-access", requireAuth, requireRole("buyer"), (req, res) => {
  res.status(200).json({
    role: "buyer",
    user: req.user.toSafeJSON(),
  });
});

export default router;
