import jwt from "jsonwebtoken";
import User, { ALLOWED_ROLES } from "../models/User.js";

const DEFAULT_WEAK_SECRETS = new Set([
  "replace_with_a_long_random_secret_key",
  "your_jwt_secret_here",
  "changeme",
  "secret",
  "jwt_secret",
  "dev_secret",
  "test_secret",
]);

/**
 * Validates JWT_SECRET on startup (and rejects missing/weak/default secrets in production).
 */
export function validateJwtSecretConfig() {
  const secret = String(process.env.JWT_SECRET || "").trim();
  const isProd = process.env.NODE_ENV === "production";
  const minLength = isProd ? 32 : 16;

  if (!secret || DEFAULT_WEAK_SECRETS.has(secret.toLowerCase())) {
    throw new Error("JWT_SECRET is missing or uses a forbidden default value.");
  }
  if (secret.length < minLength) {
    throw new Error(
      `JWT_SECRET must be at least ${minLength} characters${isProd ? " in production" : ""}.`
    );
  }
  return secret;
}

function getJwtSecret() {
  return validateJwtSecretConfig();
}

export function generateToken(user) {
  if (!ALLOWED_ROLES.includes(user.role)) {
    throw new Error("Cannot issue token for unsupported role.");
  }

  return jwt.sign(
    {
      userId: user._id.toString(),
      role: user.role,
    },
    getJwtSecret(),
    { expiresIn: "7d" }
  );
}

/**
 * Verify JWT token, enforce two-role restriction ("farmer" or "buyer"),
 * and load the current user from MongoDB.
 */
export async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || "";
    if (!authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Authentication token is required." });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({ error: "Authentication token is required." });
    }

    const decoded = jwt.verify(token, getJwtSecret());

    if (!decoded?.userId || !ALLOWED_ROLES.includes(decoded.role)) {
      return res.status(403).json({ error: "Unsupported or invalid account role." });
    }

    const user = await User.findById(decoded.userId);
    if (!user || !ALLOWED_ROLES.includes(user.role) || user.role !== decoded.role) {
      return res.status(401).json({ error: "User account is invalid or no longer exists." });
    }

    req.user = user;
    req.auth = { userId: user._id.toString(), role: user.role };
    return next();
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      return res.status(401).json({ error: "Session expired. Please log in again." });
    }
    if (err.name === "JsonWebTokenError") {
      return res.status(401).json({ error: "Invalid authentication token." });
    }
    return res.status(500).json({ error: "Authentication verification failed." });
  }
}

/**
 * Role-based authorization middleware accepting only "farmer" and/or "buyer".
 */
export function requireRole(...allowedRoles) {
  const invalidConfigured = allowedRoles.some((r) => !ALLOWED_ROLES.includes(r));
  if (allowedRoles.length === 0 || invalidConfigured) {
    throw new Error("requireRole only supports 'farmer' and 'buyer'.");
  }

  return (req, res, next) => {
    if (!req.user || !ALLOWED_ROLES.includes(req.user.role)) {
      return res.status(403).json({ error: "Access denied." });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(" or ")}.`,
      });
    }

    return next();
  };
}
