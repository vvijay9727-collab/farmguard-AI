import crypto from "crypto";
import { maskPhoneNumber, normalizePhoneE164 } from "../../utils/phoneNormalizer.js";

const BCP47_BY_LANG = {
  te: "te-IN",
  hi: "hi-IN",
  en: "en-IN",
};

/**
 * Provider-independent Telephone Voice Adapter (Phase 1 keypad IVR).
 * Does not lock in any single vendor (Exotel, Twilio, Knowlarity, etc.).
 */
export function getVoicePublicConfig() {
  const provider = (process.env.VOICE_PROVIDER || "none").trim().toLowerCase();
  const mode = (process.env.VOICE_MODE || "mock").trim().toLowerCase();
  const voiceNumber = (process.env.VOICE_NUMBER || "").trim();
  const supportPhone = (process.env.SUPPORT_PHONE || "").trim();
  const simulatorEnabled =
    process.env.NODE_ENV !== "production" &&
    String(process.env.VOICE_SIMULATOR || "").toLowerCase() === "true";

  const isLiveConfigured =
    mode === "live" &&
    provider !== "none" &&
    Boolean(voiceNumber) &&
    Boolean((process.env.VOICE_API_KEY || "").trim());

  return {
    voiceProvider: provider,
    voiceMode: mode,
    voiceConfigured: isLiveConfigured,
    voiceNumber: isLiveConfigured ? voiceNumber : null,
    supportPhoneConfigured: Boolean(supportPhone),
    simulatorEnabled,
  };
}

/**
 * Verifies incoming telephony webhook secret header/signature.
 * Rejects calls when secret is missing or mismatched.
 */
export function verifyVoiceWebhookSecret(req) {
  const expected = (process.env.VOICE_WEBHOOK_SECRET || "").trim();
  if (!expected) {
    // Wait: allow configured fallback ONLY when running internal simulator; raw webhooks MUST have secret!
    return false;
  }
  const provided = String(
    req.headers["x-voice-webhook-secret"] ||
      req.headers["x-webhook-secret"] ||
      ""
  ).trim();
  if (!provided || provided.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
}

/**
 * Parses incoming provider call/gather payload into normalized shape.
 */
export function parseVoiceWebhookInput(body = {}) {
  const rawCallId = body.callId || body.CallSid || body.call_sid || "";
  const rawCaller =
    body.callerNumber || body.From || body.from || body.caller || "";
  const rawDigits =
    body.digits !== undefined
      ? body.digits
      : body.Digits !== undefined
        ? body.Digits
        : "";
  const rawStep =
    body.step !== undefined
      ? body.step
      : body.eventId || body.sequence || body.stepSeq || "0";

  const normalizedCaller = normalizePhoneE164(String(rawCaller));
  const digits = String(rawDigits || "")
    .replace(/#/g, "")
    .trim();

  return {
    callId: String(rawCallId || "").trim(),
    normalizedCaller,
    maskedCallerNumber: maskPhoneNumber(normalizedCaller || rawCaller),
    digits,
    rawDigits: String(rawDigits || "").trim(),
    step: String(rawStep).trim(),
    isInitialEvent: Boolean(body.isStart) || String(rawStep) === "0" || String(rawStep) === "start",
    provider: (process.env.VOICE_PROVIDER || "none").trim().toLowerCase(),
  };
}

export function parseCallStatusInput(body = {}) {
  const callId = String(body.callId || body.CallSid || body.call_sid || "").trim();
  const status = String(
    body.callStatus || body.CallStatus || body.status || "completed"
  )
    .trim()
    .toLowerCase();
  const duration = Math.max(
    0,
    Number(body.duration ?? body.CallDuration ?? 0) || 0
  );
  const errorMsg =
    typeof body.error === "string" ? body.error.trim().slice(0, 200) : "";

  return { callId, status, duration, errorMsg };
}

/**
 * Builds provider-independent IVR action payload (mock JSON or future provider serializer).
 */
export function buildVoiceResponse({
  action = "gather",
  promptText,
  language = "en",
  maxDigits = 1,
  finishOnKey = "#",
  timeoutSeconds = 10,
  expectedDigits = "1,2,3,4,5,6,9,0",
  transferTo = null,
  state = "",
  sessionStatus = "active",
  callId = "",
}) {
  const lang = ["te", "hi", "en"].includes(language) ? language : "en";
  return {
    action,
    callId,
    state,
    sessionStatus,
    language: lang,
    bcp47: BCP47_BY_LANG[lang],
    promptText,
    maxDigits,
    finishOnKey,
    timeoutSeconds,
    expectedDigits,
    ...(action === "forward" && transferTo ? { transferTo } : {}),
    mode: (process.env.VOICE_MODE || "mock").trim().toLowerCase(),
  };
}
