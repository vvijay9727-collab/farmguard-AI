import { noneIvrProvider } from "./noneProvider.js";

/**
 * Provider interface for future IVR (Interactive Voice Response) support.
 * Feature-phone / IVR integration is NOT implemented or operational in this build.
 */
export function getIvrProvider() {
  return noneIvrProvider;
}

export function getIvrStatus() {
  const provider = getIvrProvider();
  return {
    ivrProvider: provider.name,
    ivrConfigured: provider.isConfigured(),
    status: "not_configured",
  };
}
