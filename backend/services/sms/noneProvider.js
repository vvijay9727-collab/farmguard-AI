/**
 * Default SMS provider used when SMS_PROVIDER=none (or unset).
 * Sends nothing and honestly reports status "not_configured".
 */
export const noneSmsProvider = {
  name: "none",

  isConfigured() {
    return false;
  },

  async send(_to, _text, _meta = {}) {
    return {
      status: "not_configured",
      provider: "none",
      providerMessageId: null,
      error: null,
    };
  },

  verifyWebhookSignature(_req) {
    return false;
  },

  parseDeliveryCallback(_body) {
    return null;
  },
};
