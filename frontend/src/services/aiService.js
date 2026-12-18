import { apiRequest } from "./api";

export function sendAiMessage({ message, language, conversationId, inputMethod = "text" }) {
  const payload = {
    message,
    language,
    inputMethod,
  };
  if (conversationId) {
    payload.conversationId = conversationId;
  }
  return apiRequest("/api/ai/chat", {
    method: "POST",
    body: payload,
  });
}

export function listAiConversations({ page = 1, limit = 15 } = {}) {
  return apiRequest(`/api/ai/conversations?page=${page}&limit=${limit}`);
}

export function getAiConversation(conversationId) {
  return apiRequest(`/api/ai/conversations/${encodeURIComponent(conversationId)}`);
}

export function deleteAiConversation(conversationId) {
  return apiRequest(`/api/ai/conversations/${encodeURIComponent(conversationId)}`, {
    method: "DELETE",
  });
}
