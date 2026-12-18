import { apiRequest } from "./api";

export async function getCombinedWeather({ farmId, refresh = false } = {}) {
  const params = new URLSearchParams();
  if (farmId) params.set("farmId", farmId);
  if (refresh) params.set("refresh", "true");
  const qs = params.toString();
  return apiRequest(`/api/weather${qs ? `?${qs}` : ""}`);
}

export async function getCurrentWeather({ farmId } = {}) {
  const params = new URLSearchParams();
  if (farmId) params.set("farmId", farmId);
  const qs = params.toString();
  return apiRequest(`/api/weather/current${qs ? `?${qs}` : ""}`);
}
