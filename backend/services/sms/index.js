import crypto from "crypto";
import SmsLog from "../../models/SmsLog.js";
import { noneSmsProvider } from "./noneProvider.js";

export const IMPORTANT_SMS_NOTIFICATION_TYPES = new Set([
  "new_purchase_request",
  "farmer_accepted_request",
  "farmer_rejected_request",
  "farmer_counter_offer",
  "buyer_counter_offer",
  "collection_proposed",
  "collection_confirmed",
  "harvest_reminder",
  "collection_reminder",
  "weather_alert",
  "requirement_response",
  "requirement_approved",
  "requirement_rejected",
]);

const PROVIDERS = {
  none: noneSmsProvider,
};

export function registerSmsProvider(name, provider) {
  if (!name || name === "none" || !provider) return;
  PROVIDERS[String(name).trim().toLowerCase()] = provider;
}

export function unregisterSmsProvider(name) {
  if (!name || name === "none") return;
  delete PROVIDERS[String(name).trim().toLowerCase()];
}

export function getActiveSmsProvider() {
  const configuredName = (process.env.SMS_PROVIDER || "none").trim().toLowerCase();
  return PROVIDERS[configuredName] || noneSmsProvider;
}

export function getSmsStatusInfo() {
  const provider = getActiveSmsProvider();
  return {
    smsProvider: provider.name,
    smsConfigured: provider.isConfigured(),
  };
}

/**
 * Send an SMS only when the user opted in, has a phone number, the event is important,
 * and a real SMS provider is configured. Never fakes delivery and never throws.
 */
export async function sendSmsForNotification({
  user,
  notificationId,
  type,
  text,
  meta = {},
}) {
  try {
    if (!user || !user.smsNotifications || !user.mobile) {
      return null;
    }

    if (!IMPORTANT_SMS_NOTIFICATION_TYPES.has(type)) {
      return null;
    }

    const provider = getActiveSmsProvider();

    if (!provider.isConfigured()) {
      const log = await SmsLog.create({
        userId: user._id,
        notificationId: notificationId || null,
        phone: user.mobile,
        text,
        provider: provider.name,
        status: "not_configured",
        providerMessageId: null,
        error: null,
      });
      return log;
    }

    let result;
    try {
      result = await provider.send(user.mobile, text, meta);
    } catch (sendErr) {
      result = {
        status: "failed",
        provider: provider.name,
        providerMessageId: null,
        error: sendErr?.message || "SMS provider error",
      };
    }

    // Safety guard: send() must NEVER mark a message as "delivered".
    const safeStatus =
      result?.status === "delivered" ? "sent" : result?.status || "failed";

    const log = await SmsLog.create({
      userId: user._id,
      notificationId: notificationId || null,
      phone: user.mobile,
      text,
      provider: result?.provider || provider.name,
      status: safeStatus,
      providerMessageId: result?.providerMessageId || null,
      error: result?.error || null,
    });
    return log;
  } catch (err) {
    console.error("[SMS] Failed to log/send SMS:", err.message);
    return null;
  }
}

/**
 * Delivery callback webhook handler skeleton.
 * The ONLY place where SmsLog.status may be updated to "delivered".
 */
export async function handleSmsDeliveryWebhook(req, res) {
  const provider = getActiveSmsProvider();

  if (!provider.isConfigured()) {
    return res.status(501).json({
      error: "SMS provider is not configured.",
      status: "not_configured",
    });
  }

  // Signature / shared-secret verification placeholder
  const expectedSecret = process.env.SMS_WEBHOOK_SECRET || "";
  const providedSecret = req.headers["x-sms-webhook-secret"] || "";
  const hasMatchingSecret =
    expectedSecret.length > 0 &&
    providedSecret.length === expectedSecret.length &&
    crypto.timingSafeEqual(
      Buffer.from(providedSecret),
      Buffer.from(expectedSecret)
    );

  if (!hasMatchingSecret && !provider.verifyWebhookSignature(req)) {
    return res.status(401).json({ error: "Invalid webhook signature." });
  }

  const parsed = provider.parseDeliveryCallback(req.body);
  if (!parsed?.providerMessageId) {
    return res.status(400).json({ error: "Invalid delivery callback payload." });
  }

  const nextStatus = parsed.status === "delivered" ? "delivered" : "failed";

  try {
    const updated = await SmsLog.findOneAndUpdate(
      { providerMessageId: parsed.providerMessageId },
      {
        $set: {
          status: nextStatus,
          error: parsed.error || null,
        },
      },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ error: "SMS log not found." });
    }

    return res.status(200).json({ updated: true, status: updated.status });
  } catch {
    return res.status(500).json({ error: "Could not process delivery callback." });
  }
}
