import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import { connectDB } from "./config/db.js";
import { validateJwtSecretConfig } from "./middleware/authMiddleware.js";
import {
  globalErrorHandler,
  sanitizeNoSqlInput,
} from "./middleware/securityMiddleware.js";
import healthRoutes from "./routes/healthRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import farmRoutes from "./routes/farmRoutes.js";
import cropRoutes from "./routes/cropRoutes.js";
import productRoutes from "./routes/productRoutes.js";
import marketplaceRoutes from "./routes/marketplaceRoutes.js";
import purchaseRequestRoutes from "./routes/purchaseRequestRoutes.js";
import orderRoutes from "./routes/orderRoutes.js";
import requirementRoutes from "./routes/requirementRoutes.js";
import messageRoutes from "./routes/messageRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";
import weatherRoutes from "./routes/weatherRoutes.js";
import voiceRoutes from "./routes/voiceRoutes.js";
import diseaseRoutes from "./routes/diseaseRoutes.js";
import { startReminderScheduler } from "./services/reminderService.js";
import { UPLOADS_DIR } from "./middleware/uploadMiddleware.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load backend/.env first, then fall back to root .env if needed.
dotenv.config({ path: path.resolve(__dirname, ".env") });
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const app = express();
const PORT = process.env.PORT || 5000;

function normalizeOrigin(origin) {
  return String(origin || "").trim().replace(/\/+$/, "");
}

function getAllowedCorsOrigins() {
  const isProd = process.env.NODE_ENV === "production";
  const rawList = (process.env.CORS_ORIGIN || "")
    .split(",")
    .map(normalizeOrigin)
    .filter(
      (item) =>
        item &&
        !item.includes("*") &&
        (!isProd || item.toLowerCase() !== "http://localhost:5173")
    );

  if (!isProd) {
    rawList.push("http://localhost:5173");
  }
  return new Set(rawList);
}

const allowedCorsOrigins = getAllowedCorsOrigins();

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);
app.use(
  cors({
    origin(requestOrigin, callback) {
      if (!requestOrigin) {
        return callback(null, true);
      }
      const cleanOrigin = normalizeOrigin(requestOrigin);
      if (allowedCorsOrigins.has(cleanOrigin)) {
        return callback(null, true);
      }
      return callback(new Error("Origin not allowed by CORS"));
    },
    allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key"],
    credentials: true,
  })
);
app.use(compression());
app.use(express.json({ limit: "256kb" }));
app.use(sanitizeNoSqlInput);
app.use(
  "/uploads",
  express.static(UPLOADS_DIR, {
    maxAge: "7d",
    setHeaders(res) {
      res.setHeader("Cache-Control", "public, max-age=604800");
      res.setHeader("X-Content-Type-Options", "nosniff");
    },
  })
);

app.use("/api", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/farms", farmRoutes);
app.use("/api/crops", cropRoutes);
app.use("/api/products", productRoutes);
app.use("/api/marketplace", marketplaceRoutes);
app.use("/api/requests", purchaseRequestRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/requirements", requirementRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/weather", weatherRoutes);
app.use("/api/voice", voiceRoutes);
app.use("/api/disease-detection", diseaseRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: "Route not found" });
});

app.use(globalErrorHandler);

async function startServer() {
  validateJwtSecretConfig();
  await connectDB();
  startReminderScheduler();
  app.listen(PORT, () => {
    console.log(`[Server] FarmGuard AI backend listening on http://localhost:${PORT}`);
  });
}

startServer();
