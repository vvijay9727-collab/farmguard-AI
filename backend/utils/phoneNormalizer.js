/**
 * Normalizes phone numbers to E.164 format defaulting to India (+91).
 * Handles formats like "9876543210", "09876543210", "919876543210", "+91 98765-43210".
 */
export function normalizePhoneE164(raw) {
  if (typeof raw !== "string") return "";
  const cleaned = raw.replace(/[\s().-]/g, "").trim();
  if (!cleaned) return "";

  if (cleaned.startsWith("+")) {
    return /^\+[1-9][0-9]{7,14}$/.test(cleaned) ? cleaned : "";
  }

  const digits = cleaned.replace(/[^0-9]/g, "");
  if (!digits) return "";

  // 10-digit Indian mobile number -> +91XXXXXXXXXX
  if (/^[6-9][0-9]{9}$/.test(digits) || /^[0-9]{10}$/.test(digits)) {
    return `+91${digits}`;
  }

  // 11-digit starting with leading 0 (0XXXXXXXXXX)
  if (digits.length === 11 && digits.startsWith("0")) {
    return `+91${digits.slice(1)}`;
  }

  // 12-digit starting with 91
  if (digits.length === 12 && digits.startsWith("91")) {
    return `+${digits}`;
  }

  return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : "";
}

/**
 * Masks phone number for session/log storage so full numbers are not unnecessarily exposed in logs.
 * Example: "+919876543210" -> "+91******3210"
 */
export function maskPhoneNumber(raw) {
  const norm = normalizePhoneE164(raw) || String(raw || "").trim();
  if (!norm) return "unknown";
  if (norm.length <= 6) return "******";
  const prefix = norm.slice(0, 3);
  const tail = norm.slice(-4);
  const stars = "*".repeat(Math.max(4, norm.length - 7));
  return `${prefix}${stars}${tail}`;
}
