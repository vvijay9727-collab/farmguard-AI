import { apiRequest } from "./api";

export const REQUIREMENT_STATUS_META = {
  open: {
    labelKey: "wantedStatusOpen",
    badgeClass: "bg-green-100 text-green-950 border-green-300",
  },
  closed: {
    labelKey: "wantedStatusClosed",
    badgeClass: "bg-slate-200 text-slate-800 border-slate-300",
  },
  fulfilled: {
    labelKey: "wantedStatusFulfilled",
    badgeClass: "bg-emerald-200 text-emerald-950 border-emerald-400",
  },
};

export const RESPONSE_STATUS_META = {
  farmer_responded: {
    labelKey: "wantedRespPending",
    badgeClass: "bg-amber-100 text-amber-950 border-amber-300",
  },
  buyer_approved: {
    labelKey: "wantedRespApproved",
    badgeClass: "bg-emerald-200 text-emerald-950 border-emerald-400",
  },
  buyer_rejected: {
    labelKey: "wantedRespRejected",
    badgeClass: "bg-red-100 text-red-900 border-red-300",
  },
  withdrawn: {
    labelKey: "wantedRespWithdrawn",
    badgeClass: "bg-slate-200 text-slate-800 border-slate-300",
  },
  cancelled: {
    labelKey: "wantedRespCancelled",
    badgeClass: "bg-slate-200 text-slate-800 border-slate-300",
  },
};

// Buyer APIs
export function createBuyerRequirement(payload) {
  return apiRequest("/api/requirements", { method: "POST", body: payload });
}

export function listMyBuyerRequirements(params = {}) {
  const qs = new URLSearchParams();
  if (params.status) qs.set("status", params.status);
  if (params.page) qs.set("page", String(params.page));
  if (params.limit) qs.set("limit", String(params.limit));
  if (params.lite) qs.set("lite", "true");
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest(`/api/requirements/mine${suffix}`);
}

export function updateMyBuyerRequirement(id, payload) {
  return apiRequest(`/api/requirements/${id}`, { method: "PUT", body: payload });
}

export function closeMyBuyerRequirement(id) {
  return apiRequest(`/api/requirements/${id}/close`, { method: "POST" });
}

export function getBuyerRequirementResponses(id) {
  return apiRequest(`/api/requirements/${id}/responses`);
}

export function approveRequirementResponse(responseId) {
  return apiRequest(`/api/requirements/responses/${responseId}/approve`, {
    method: "POST",
  });
}

export function rejectRequirementResponse(responseId) {
  return apiRequest(`/api/requirements/responses/${responseId}/reject`, {
    method: "POST",
  });
}

// Farmer APIs
export function listOpenBuyerRequirements(params = {}) {
  const qs = new URLSearchParams();
  if (params.search) qs.set("search", params.search);
  if (params.category) qs.set("category", params.category);
  if (params.location) qs.set("location", params.location);
  if (params.minQuantity !== undefined && params.minQuantity !== "") {
    qs.set("minQuantity", String(params.minQuantity));
  }
  if (params.page) qs.set("page", String(params.page));
  if (params.limit) qs.set("limit", String(params.limit));
  if (params.lite) qs.set("lite", "true");
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest(`/api/requirements/open${suffix}`);
}

export function listMyRequirementResponses(params = {}) {
  const qs = new URLSearchParams();
  if (params.status) qs.set("status", params.status);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest(`/api/requirements/responses/mine${suffix}`);
}

export function respondToRequirement(requirementId, payload) {
  return apiRequest(`/api/requirements/${requirementId}/respond`, {
    method: "POST",
    body: payload,
  });
}

export function withdrawMyRequirementResponse(responseId) {
  return apiRequest(`/api/requirements/responses/${responseId}/withdraw`, {
    method: "POST",
  });
}
