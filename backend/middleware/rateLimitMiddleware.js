import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { normalizePhoneE164 } from "../utils/phoneNormalizer.js";

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "Too many login attempts. Please wait 15 minutes and try again.",
  },
});

export const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "Too many registration attempts. Please try again later.",
  },
});

export const messageSendLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?._id?.toString() || ipKeyGenerator(req.ip),
  message: {
    error: "You are sending messages too quickly. Please wait a moment and try again.",
  },
});

export const aiChatLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?._id?.toString() || ipKeyGenerator(req.ip),
  message: {
    error: "Too many AI requests. Please wait a minute and try again.",
    errorCode: "RATE_LIMIT",
  },
});

export const weatherLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?._id?.toString() || ipKeyGenerator(req.ip),
  message: {
    error: "Too many weather requests. Please wait a minute and try again.",
    errorCode: "WEATHER_RATE_LIMIT",
  },
});

export const voiceWebhookLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const caller =
      req.body?.callerNumber || req.body?.From || req.body?.from || "";
    const norm = normalizePhoneE164(String(caller));
    return norm || req.user?._id?.toString() || ipKeyGenerator(req.ip);
  },
  message: {
    error: "Too many telephone assistant requests. Please try again shortly.",
  },
});

export const diseaseLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?._id?.toString() || ipKeyGenerator(req.ip),
  message: {
    error: "Too many disease scan requests. Please wait a minute and try again.",
    errorCode: "RATE_LIMIT",
  },
});
