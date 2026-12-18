/**
 * IVR Placeholder Provider (NOT configured, NOT operational).
 * See docs/FEATURE_PHONE_ARCHITECTURE.md for future integration plan.
 */
export const noneIvrProvider = {
  name: "none",

  isConfigured() {
    return false;
  },

  async startOutboundCall(_to, _menuScript) {
    return {
      status: "not_configured",
      provider: "none",
      callId: null,
    };
  },

  async buildVoiceMenuResponse(_sessionInput) {
    return {
      status: "not_configured",
      provider: "none",
      promptText: "",
    };
  },
};
