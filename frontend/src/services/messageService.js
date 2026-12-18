import { apiRequest, isNetworkFailureError } from "./api";

export async function listConversations() {
  return apiRequest("/api/messages/conversations");
}

export async function getConversationMessages(
  conversationId,
  page = 1,
  limit = 30
) {
  return apiRequest(
    `/api/messages/conversation/${conversationId}?page=${page}&limit=${limit}`
  );
}

export async function markConversationRead(conversationId) {
  return apiRequest(`/api/messages/conversation/${conversationId}/read`, {
    method: "PATCH",
  });
}

export async function sendMessage({ purchaseRequestId, orderId, content }) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    const err = new Error("This action needs an internet connection.");
    err.needsInternet = true;
    err.code = "NEEDS_INTERNET";
    throw err;
  }
  try {
    const data = await apiRequest("/api/messages", {
      method: "POST",
      body: {
        ...(purchaseRequestId ? { purchaseRequestId } : {}),
        ...(orderId ? { orderId } : {}),
        content,
      },
    });
    return data.message;
  } catch (err) {
    if (isNetworkFailureError(err)) {
      err.needsInternet = true;
      err.code = "NEEDS_INTERNET";
    }
    throw err;
  }
}
