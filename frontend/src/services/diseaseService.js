import { apiRequest, apiUrl, getStoredToken } from "./api";

export const SEVERITY_META = {
  low: {
    labelKey: "diseaseSeverityLow",
    badgeClass: "border-green-400 bg-green-100 text-green-950",
  },
  medium: {
    labelKey: "diseaseSeverityMedium",
    badgeClass: "border-amber-400 bg-amber-100 text-amber-950",
  },
  high: {
    labelKey: "diseaseSeverityHigh",
    badgeClass: "border-red-400 bg-red-100 text-red-950",
  },
  unknown: {
    labelKey: "diseaseSeverityUnknown",
    badgeClass: "border-slate-300 bg-slate-100 text-slate-800",
  },
};

export const CONFIDENCE_META = {
  low: "diseaseConfidenceLow",
  medium: "diseaseConfidenceMedium",
  high: "diseaseConfidenceHigh",
};

export async function analyzeCropDisease({ file, cropName = "", language = "en" }) {
  const fd = new FormData();
  fd.append("image", file);
  if (cropName && cropName.trim()) {
    fd.append("cropName", cropName.trim());
  }
  fd.append("language", language);

  return apiRequest("/api/disease-detection/analyze", {
    method: "POST",
    body: fd,
  });
}

export function listDiseaseHistory({ page = 1, limit = 10 } = {}) {
  const qs = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  return apiRequest(`/api/disease-detection/history?${qs.toString()}`);
}

export function getDiseaseReport(id) {
  return apiRequest(`/api/disease-detection/${id}`);
}

export function deleteDiseaseReport(id) {
  return apiRequest(`/api/disease-detection/${id}`, {
    method: "DELETE",
  });
}

/**
 * Fetches a private report image using the farmer's JWT Bearer token and returns an ObjectURL.
 */
export async function fetchAuthorizedDiseaseImageUrl(reportId) {
  const token = getStoredToken();
  if (!token || !reportId) return null;

  const response = await fetch(
    apiUrl(`/api/disease-detection/${reportId}/image`),
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );
  if (!response.ok) {
    return null;
  }
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}
