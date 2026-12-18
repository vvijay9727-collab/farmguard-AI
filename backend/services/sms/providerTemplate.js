/**
 * TEMPLATE FOR REAL SMS PROVIDER INTEGRATION (e.g., Twilio or MSG91).
 * Do NOT hardcode API keys here. Read process.env.SMS_API_KEY and process.env.SMS_SENDER_ID.
 *
 * Interface every provider must implement:
 *   name: string
 *   isConfigured(): boolean
 *   send(to, text, meta): Promise<{ status: "queued" | "sent" | "failed" | "not_configured", provider, providerMessageId, error }>
 *     NOTE: NEVER return status "delivered" from send(). Only the delivery callback may set "delivered".
 *   verifyWebhookSignature(req): boolean
 *   parseDeliveryCallback(body): { providerMessageId: string, status: "delivered" | "failed", error?: string } | null
 *
 * Example MSG91 / Twilio pattern:
 *
 * export const twilioSmsProvider = {
 *   name: "twilio",
 *   isConfigured() {
 *     return Boolean(process.env.SMS_API_KEY && process.env.SMS_SENDER_ID);
 *   },
 *   async send(to, text, _meta) {
 *     // Call provider HTTPS API using process.env.SMS_API_KEY & process.env.SMS_SENDER_ID
 *     // Return { status: "queued", provider: "twilio", providerMessageId: sid, error: null }
 *     // On API error, return { status: "failed", provider: "twilio", providerMessageId: null, error: err.message }
 *   },
 *   verifyWebhookSignature(req) {
 *     // Verify X-Twilio-Signature or HMAC header against SMS_WEBHOOK_SECRET
 *     return false;
 *   },
 *   parseDeliveryCallback(body) {
 *     // Map provider status ("delivered" -> "delivered", "undelivered"/"failed" -> "failed")
 *     return null;
 *   },
 * };
 */
export {};
