import { apiRequest } from "./api";

export function fetchVoiceConfig() {
  return apiRequest("/api/voice/config");
}

export function stepVoiceSimulator(payload) {
  return apiRequest("/api/voice/simulator", {
    method: "POST",
    body: payload,
  });
}
