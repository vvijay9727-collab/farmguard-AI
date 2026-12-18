import { apiRequest, isNetworkFailureError } from "./api";
import { enqueueOfflineAction } from "../offline/offlineDb";

export function notifyBellRefresh() {
  try {
    window.dispatchEvent(new CustomEvent("farmguard:notifications-changed"));
  } catch {
    // Ignore event errors
  }
}

export async function listNotifications({
  page = 1,
  limit = 15,
  unreadOnly = false,
} = {}) {
  const query = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  if (unreadOnly) query.set("unreadOnly", "true");
  return apiRequest(`/api/notifications?${query.toString()}`);
}

export async function fetchUnreadNotificationCount() {
  return apiRequest("/api/notifications/unread-count");
}

export async function markNotificationRead(id) {
  try {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw Object.assign(new Error("Offline"), { isNetworkError: true });
    }
    const res = await apiRequest(`/api/notifications/${id}/read`, {
      method: "PATCH",
    });
    notifyBellRefresh();
    return res;
  } catch (err) {
    if (isNetworkFailureError(err)) {
      await enqueueOfflineAction({
        entity: "notification",
        operation: "mark_read",
        targetId: id,
        displayLabel: "Mark notification read",
      });
      notifyBellRefresh();
      return { queuedOffline: true };
    }
    throw err;
  }
}

export async function markAllNotificationsRead() {
  try {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw Object.assign(new Error("Offline"), { isNetworkError: true });
    }
    const res = await apiRequest("/api/notifications/read-all", {
      method: "PATCH",
    });
    notifyBellRefresh();
    return res;
  } catch (err) {
    if (isNetworkFailureError(err)) {
      await enqueueOfflineAction({
        entity: "notification",
        operation: "mark_all_read",
        displayLabel: "Mark all notifications read",
      });
      notifyBellRefresh();
      return { queuedOffline: true };
    }
    throw err;
  }
}

export async function fetchSmsStatus() {
  return apiRequest("/api/notifications/sms-status");
}
