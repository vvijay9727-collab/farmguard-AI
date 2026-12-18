import mongoose from "mongoose";
import IdempotencyRecord from "../models/IdempotencyRecord.js";

/**
 * Supports Idempotency-Key header on queued POST endpoints (24h TTL storage).
 * Returns the original stored response if the same user replays the same key + path.
 */
export async function idempotencyGuard(req, res, next) {
  const rawKey = req.get("Idempotency-Key");
  if (!rawKey) {
    return next();
  }

  const key = rawKey.trim();
  if (key.length < 8 || key.length > 120) {
    return res.status(400).json({
      error: "Invalid Idempotency-Key header.",
    });
  }

  if (!req.user?._id || mongoose.connection.readyState !== 1) {
    return next();
  }

  const reqPath = `${req.baseUrl || ""}${req.path || ""}`;

  try {
    const existing = await IdempotencyRecord.findOne({
      userId: req.user._id,
      key,
      path: reqPath,
    }).lean();

    if (existing) {
      return res.status(existing.statusCode).json(existing.responseBody);
    }

    const originalJson = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        IdempotencyRecord.create({
          userId: req.user._id,
          key,
          method: req.method,
          path: reqPath,
          statusCode: res.statusCode,
          responseBody: body,
        }).catch(() => {
          // Ignore duplicate race errors (11000) cleanly
        });
      }
      return originalJson(body);
    };

    return next();
  } catch {
    return next();
  }
}
