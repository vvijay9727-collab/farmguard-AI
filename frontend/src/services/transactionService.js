import { apiRequest, isNetworkFailureError } from "./api";

function ensureOnlineBeforeMutation() {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    const err = new Error("This action needs an internet connection.");
    err.needsInternet = true;
    err.code = "NEEDS_INTERNET";
    throw err;
  }
}

async function onlineOnlyRequest(path, options) {
  ensureOnlineBeforeMutation();
  try {
    return await apiRequest(path, options);
  } catch (err) {
    if (isNetworkFailureError(err)) {
      err.needsInternet = true;
      err.code = "NEEDS_INTERNET";
    }
    throw err;
  }
}

export const REQUEST_STATUS_META = {
  pending: {
    labelKey: "reqStatusPending",
    badgeClass: "border-amber-300 bg-amber-50 text-amber-950",
  },
  offer_received: {
    labelKey: "reqStatusOfferReceived",
    badgeClass: "border-blue-300 bg-blue-50 text-blue-950",
  },
  negotiation: {
    labelKey: "reqStatusNegotiation",
    badgeClass: "border-purple-300 bg-purple-50 text-purple-950",
  },
  accepted: {
    labelKey: "reqStatusAccepted",
    badgeClass: "border-green-400 bg-green-100 text-green-950",
  },
  rejected: {
    labelKey: "reqStatusRejected",
    badgeClass: "border-red-300 bg-red-50 text-red-900",
  },
  cancelled: {
    labelKey: "reqStatusCancelled",
    badgeClass: "border-slate-300 bg-slate-100 text-slate-800",
  },
};

export const ORDER_STATUS_META = {
  accepted: {
    labelKey: "orderStatusAccepted",
    badgeClass: "border-green-400 bg-green-50 text-green-950",
  },
  collection_scheduled: {
    labelKey: "orderStatusCollectionScheduled",
    badgeClass: "border-blue-300 bg-blue-50 text-blue-950",
  },
  ready_for_pickup: {
    labelKey: "orderStatusReadyForPickup",
    badgeClass: "border-indigo-300 bg-indigo-50 text-indigo-950",
  },
  in_transit: {
    labelKey: "orderStatusInTransit",
    badgeClass: "border-amber-300 bg-amber-50 text-amber-950",
  },
  completed: {
    labelKey: "orderStatusCompleted",
    badgeClass: "border-green-600 bg-green-200 text-green-950",
  },
  cancelled: {
    labelKey: "orderStatusCancelled",
    badgeClass: "border-red-300 bg-red-50 text-red-900",
  },
};

export const FORWARD_ORDER_STEPS = [
  "accepted",
  "collection_scheduled",
  "ready_for_pickup",
  "in_transit",
  "completed",
];

export const OPEN_REQUEST_STATUSES = [
  "pending",
  "offer_received",
  "negotiation",
];

export async function createPurchaseRequest(payload) {
  const data = await onlineOnlyRequest("/api/requests", {
    method: "POST",
    body: payload,
  });
  return data.request;
}

export async function listMyPurchaseRequests(params = {}) {
  const query = new URLSearchParams();
  if (params.status) query.set("status", params.status);
  if (params.negotiating) query.set("negotiating", "true");
  const qs = query.toString();
  return apiRequest(`/api/requests${qs ? `?${qs}` : ""}`);
}

export async function getPurchaseRequestById(id) {
  const data = await apiRequest(`/api/requests/${id}`);
  return data.request;
}

export async function counterOfferPurchaseRequest(id, payload) {
  const data = await onlineOnlyRequest(`/api/requests/${id}/counter`, {
    method: "POST",
    body: payload,
  });
  return data.request;
}

export async function acceptPurchaseRequest(id) {
  return onlineOnlyRequest(`/api/requests/${id}/accept`, {
    method: "POST",
  });
}

export async function rejectPurchaseRequest(id, reason = "") {
  const data = await onlineOnlyRequest(`/api/requests/${id}/reject`, {
    method: "POST",
    body: { reason },
  });
  return data.request;
}

export async function cancelPurchaseRequest(id) {
  const data = await onlineOnlyRequest(`/api/requests/${id}/cancel`, {
    method: "POST",
  });
  return data.request;
}

export async function listMyOrders(params = {}) {
  const query = new URLSearchParams();
  if (params.status) query.set("status", params.status);
  const qs = query.toString();
  return apiRequest(`/api/orders${qs ? `?${qs}` : ""}`);
}

export async function getOrderById(id) {
  const data = await apiRequest(`/api/orders/${id}`);
  return data.order;
}

export async function updateOrderStatus(id, status) {
  const data = await onlineOnlyRequest(`/api/orders/${id}/status`, {
    method: "PATCH",
    body: { status },
  });
  return data.order;
}

export async function cancelOrder(id) {
  const data = await onlineOnlyRequest(`/api/orders/${id}/cancel`, {
    method: "POST",
  });
  return data.order;
}

export async function markOrderPaymentByFarmer(id) {
  const data = await onlineOnlyRequest(`/api/orders/${id}/payment`, {
    method: "PATCH",
  });
  return data.order;
}

export async function updateOrderContactConsent(id, sharePhone) {
  const data = await onlineOnlyRequest(`/api/orders/${id}/contact-consent`, {
    method: "PATCH",
    body: { sharePhone },
  });
  return data.order;
}

export async function proposeCollectionDetails(id, payload) {
  const data = await onlineOnlyRequest(`/api/orders/${id}/collection`, {
    method: "PUT",
    body: payload,
  });
  return data.order;
}

export async function confirmCollectionDetails(id) {
  const data = await onlineOnlyRequest(`/api/orders/${id}/collection/confirm`, {
    method: "POST",
  });
  return data.order;
}
