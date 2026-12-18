import {
  ALLOWED_BUYER_TYPES,
  ALLOWED_LANGUAGES,
  ALLOWED_ROLES,
} from "../models/User.js";

const MOBILE_REGEX = /^\+?[0-9]{10,15}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeMobile(mobile) {
  if (typeof mobile !== "string") return "";
  return mobile.replace(/[\s()-]/g, "").trim();
}

export function validateRegistrationInput(body = {}) {
  const errors = [];

  const role = typeof body.role === "string" ? body.role.trim().toLowerCase() : "";
  if (!ALLOWED_ROLES.includes(role)) {
    return {
      valid: false,
      errors: ["Invalid role. Only 'farmer' and 'buyer' roles are allowed."],
    };
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (name.length < 2 || name.length > 100) {
    errors.push("Name must be between 2 and 100 characters.");
  }

  const mobile = normalizeMobile(body.mobile);
  if (!MOBILE_REGEX.test(mobile)) {
    errors.push("Mobile number must contain 10 to 15 digits.");
  }

  const rawEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (rawEmail && !EMAIL_REGEX.test(rawEmail)) {
    errors.push("Please provide a valid email address.");
  }

  const password = typeof body.password === "string" ? body.password : "";
  if (password.length < 6 || password.length > 128) {
    errors.push("Password must be between 6 and 128 characters.");
  }

  const location = typeof body.location === "string" ? body.location.trim() : "";
  if (location.length < 2 || location.length > 150) {
    errors.push("Location must be between 2 and 150 characters.");
  }

  const preferredLanguage =
    typeof body.preferredLanguage === "string"
      ? body.preferredLanguage.trim().toLowerCase()
      : "en";
  if (!ALLOWED_LANGUAGES.includes(preferredLanguage)) {
    errors.push("Preferred language must be 'en', 'te', or 'hi'.");
  }

  let buyerType;
  if (role === "buyer") {
    buyerType =
      typeof body.buyerType === "string"
        ? body.buyerType.trim().toLowerCase()
        : "individual";
    if (!ALLOWED_BUYER_TYPES.includes(buyerType)) {
      errors.push("Invalid buyer type.");
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    data: {
      name,
      mobile,
      email: rawEmail || undefined,
      password,
      role,
      preferredLanguage,
      location,
      buyerType,
    },
  };
}

export function validateLoginInput(body = {}) {
  const errors = [];
  const mobile = normalizeMobile(body.mobile);
  const password = typeof body.password === "string" ? body.password : "";

  if (!MOBILE_REGEX.test(mobile)) {
    errors.push("Please enter a valid mobile number.");
  }
  if (!password) {
    errors.push("Password is required.");
  }

  let expectedRole;
  if (body.role !== undefined && body.role !== null && body.role !== "") {
    expectedRole =
      typeof body.role === "string" ? body.role.trim().toLowerCase() : "";
    if (!ALLOWED_ROLES.includes(expectedRole)) {
      errors.push("Invalid role. Only 'farmer' and 'buyer' roles are allowed.");
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    data: {
      mobile,
      password,
      expectedRole,
    },
  };
}

export function validateProfileUpdateInput(body = {}, currentRole) {
  const errors = [];

  if ("role" in body) {
    return {
      valid: false,
      errors: ["User role cannot be changed."],
    };
  }

  const updates = {};

  if ("name" in body) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (name.length < 2 || name.length > 100) {
      errors.push("Name must be between 2 and 100 characters.");
    } else {
      updates.name = name;
    }
  }

  if ("location" in body) {
    const location = typeof body.location === "string" ? body.location.trim() : "";
    if (location.length < 2 || location.length > 150) {
      errors.push("Location must be between 2 and 150 characters.");
    } else {
      updates.location = location;
    }
  }

  if ("preferredLanguage" in body) {
    const preferredLanguage =
      typeof body.preferredLanguage === "string"
        ? body.preferredLanguage.trim().toLowerCase()
        : "";
    if (!ALLOWED_LANGUAGES.includes(preferredLanguage)) {
      errors.push("Preferred language must be 'en', 'te', or 'hi'.");
    } else {
      updates.preferredLanguage = preferredLanguage;
    }
  }

  if ("email" in body) {
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (email && !EMAIL_REGEX.test(email)) {
      errors.push("Please provide a valid email address.");
    } else {
      updates.email = email || undefined;
    }
  }

  if ("buyerType" in body && currentRole === "buyer") {
    const buyerType =
      typeof body.buyerType === "string"
        ? body.buyerType.trim().toLowerCase()
        : "";
    if (!ALLOWED_BUYER_TYPES.includes(buyerType)) {
      errors.push("Invalid buyer type.");
    } else {
      updates.buyerType = buyerType;
    }
  }

  if ("profileDetails" in body && body.profileDetails && typeof body.profileDetails === "object") {
    const villageOrTown =
      typeof body.profileDetails.villageOrTown === "string"
        ? body.profileDetails.villageOrTown.trim().slice(0, 120)
        : undefined;
    const bio =
      typeof body.profileDetails.bio === "string"
        ? body.profileDetails.bio.trim().slice(0, 300)
        : undefined;
    updates.profileDetails = {
      ...(villageOrTown !== undefined ? { villageOrTown } : {}),
      ...(bio !== undefined ? { bio } : {}),
    };
  }

  if ("smsNotifications" in body) {
    if (typeof body.smsNotifications !== "boolean") {
      errors.push("smsNotifications must be true or false.");
    } else {
      updates.smsNotifications = body.smsNotifications;
    }
  }

  if ("lowDataMode" in body) {
    if (typeof body.lowDataMode !== "boolean") {
      errors.push("lowDataMode must be true or false.");
    } else {
      updates.lowDataMode = body.lowDataMode;
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return { valid: true, data: updates };
}
