import express from "express";
import { requireAuth, requireRole } from "../middleware/authMiddleware.js";
import { weatherLimiter } from "../middleware/rateLimitMiddleware.js";
import {
  getCombinedWeather,
  getCurrentWeather,
  getForecastWeather,
} from "../controllers/weatherController.js";

const router = express.Router();

// Strictly farmer-only (buyers receive 403)
router.use(requireAuth, requireRole("farmer"), weatherLimiter);

router.get("/", getCombinedWeather);
router.get("/current", getCurrentWeather);
router.get("/forecast", getForecastWeather);

export default router;
