import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import User, { ALLOWED_ROLES } from "../models/User.js";
import { generateToken } from "../middleware/authMiddleware.js";
import {
  validateLoginInput,
  validateProfileUpdateInput,
  validateRegistrationInput,
} from "../utils/validation.js";

function ensureDbConnected(res) {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({
      error: "Database is not connected. Please verify MongoDB is running.",
    });
    return false;
  }
  return true;
}

export async function register(req, res) {
  if (!ensureDbConnected(res)) return;

  const validation = validateRegistrationInput(req.body);
  if (!validation.valid) {
    return res.status(400).json({
      error: validation.errors[0],
      errors: validation.errors,
    });
  }

  const {
    name,
    mobile,
    email,
    password,
    role,
    preferredLanguage,
    location,
    buyerType,
  } = validation.data;

  try {
    const existingMobile = await User.findOne({ mobile });
    if (existingMobile) {
      return res.status(409).json({
        error: "An account with this mobile number already exists.",
      });
    }

    if (email) {
      const existingEmail = await User.findOne({ email });
      if (existingEmail) {
        return res.status(409).json({
          error: "An account with this email address already exists.",
        });
      }
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const user = await User.create({
      name,
      mobile,
      ...(email ? { email } : {}),
      passwordHash,
      role,
      preferredLanguage,
      location,
      ...(role === "buyer" ? { buyerType } : {}),
    });

    const token = generateToken(user);

    return res.status(201).json({
      token,
      user: user.toSafeJSON(),
    });
  } catch (err) {
    if (err.name === "ValidationError") {
      const firstMsg = Object.values(err.errors)[0]?.message || "Validation failed.";
      return res.status(400).json({ error: firstMsg });
    }
    return res.status(500).json({ error: "Registration failed. Please try again." });
  }
}

export async function login(req, res) {
  if (!ensureDbConnected(res)) return;

  const validation = validateLoginInput(req.body);
  if (!validation.valid) {
    return res.status(400).json({
      error: validation.errors[0],
      errors: validation.errors,
    });
  }

  const { mobile, password, expectedRole } = validation.data;

  try {
    const user = await User.findOne({ mobile }).select("+passwordHash");
    if (!user) {
      return res.status(401).json({ error: "Invalid mobile number or password." });
    }

    if (!ALLOWED_ROLES.includes(user.role)) {
      return res.status(403).json({ error: "Unsupported account role." });
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      return res.status(401).json({ error: "Invalid mobile number or password." });
    }

    if (expectedRole && user.role !== expectedRole) {
      return res.status(403).json({
        error: `This mobile number is registered as a ${user.role}. Please use the ${user.role} login page.`,
      });
    }

    const token = generateToken(user);

    return res.status(200).json({
      token,
      user: user.toSafeJSON(),
    });
  } catch {
    return res.status(500).json({ error: "Login failed. Please try again." });
  }
}

export async function getMe(req, res) {
  return res.status(200).json({
    user: req.user.toSafeJSON(),
  });
}

export async function updateProfile(req, res) {
  if (!ensureDbConnected(res)) return;

  const validation = validateProfileUpdateInput(req.body, req.user.role);
  if (!validation.valid) {
    return res.status(400).json({
      error: validation.errors[0],
      errors: validation.errors,
    });
  }

  const updates = validation.data;

  try {
    if ("email" in updates) {
      if (updates.email) {
        const existingEmail = await User.findOne({
          email: updates.email,
          _id: { $ne: req.user._id },
        });
        if (existingEmail) {
          return res.status(409).json({
            error: "Another account is already using this email address.",
          });
        }
        req.user.email = updates.email;
      } else {
        req.user.email = undefined;
      }
    }

    if ("name" in updates) req.user.name = updates.name;
    if ("location" in updates) req.user.location = updates.location;
    if ("preferredLanguage" in updates) {
      req.user.preferredLanguage = updates.preferredLanguage;
    }
    if ("buyerType" in updates && req.user.role === "buyer") {
      req.user.buyerType = updates.buyerType;
    }
    if ("profileDetails" in updates) {
      req.user.profileDetails = {
        ...req.user.profileDetails?.toObject?.(),
        ...updates.profileDetails,
      };
    }
    if ("smsNotifications" in updates) {
      req.user.smsNotifications = updates.smsNotifications;
    }
    if ("lowDataMode" in updates) {
      req.user.lowDataMode = updates.lowDataMode;
    }

    await req.user.save();

    return res.status(200).json({
      user: req.user.toSafeJSON(),
    });
  } catch (err) {
    if (err.name === "ValidationError") {
      const firstMsg = Object.values(err.errors)[0]?.message || "Validation failed.";
      return res.status(400).json({ error: firstMsg });
    }
    return res.status(500).json({ error: "Could not update profile." });
  }
}

/**
 * Sets or changes the farmer's 4-digit keypad PIN for the Telephone Assistant.
 * PIN is bcrypt hashed and never returned or logged.
 */
export async function setPhonePin(req, res) {
  if (!ensureDbConnected(res)) return;

  if (req.user.role !== "farmer") {
    return res.status(403).json({ error: "Phone PIN is only available for farmers." });
  }

  const rawPin = typeof req.body?.pin === "string" ? req.body.pin.trim() : "";
  if (!/^[0-9]{4}$/.test(rawPin)) {
    return res.status(400).json({ error: "Phone PIN must be exactly 4 digits (0-9)." });
  }

  try {
    const pinHash = await bcrypt.hash(rawPin, 12);
    req.user.phonePinHash = pinHash;
    req.user.phonePinConfigured = true;
    req.user.phonePinFailedAttempts = 0;
    req.user.phonePinLockedUntil = null;
    await req.user.save();

    return res.status(200).json({
      user: req.user.toSafeJSON(),
    });
  } catch {
    return res.status(500).json({ error: "Could not save phone PIN." });
  }
}
