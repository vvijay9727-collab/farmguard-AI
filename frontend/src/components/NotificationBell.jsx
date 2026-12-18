import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, RefreshCw } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useLowData } from "../context/LowDataContext";
import { useTranslation } from "../hooks/useTranslation";
import { fetchUnreadNotificationCount } from "../services/notificationService";

const POLL_MS = 45000;

/**
 * Header notification bell with unread badge.
 * Polls lightweight unread-count every 45s ONLY while tab is visible and online.
 */
export function NotificationBell() {
  const { user, isAuthenticated } = useAuth();
  const { lowDataMode } = useLowData();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [unreadCount, setUnreadCount] = useState(0);

  const refreshUnread = useCallback(async () => {
    if (!isAuthenticated || !user) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    if (
      typeof document !== "undefined" &&
      document.visibilityState !== "visible"
    ) {
      return;
    }

    try {
      const data = await fetchUnreadNotificationCount();
      if (typeof data?.unreadCount === "number") {
        setUnreadCount(data.unreadCount);
      }
    } catch {
      // Keep UI quiet on transient network errors
    }
  }, [isAuthenticated, user]);

  useEffect(() => {
    if (!isAuthenticated || !user) {
      setUnreadCount(0);
      return undefined;
    }

    refreshUnread();

    // Disable background polling completely when Low-Data mode is active
    const interval = lowDataMode ? null : window.setInterval(refreshUnread, POLL_MS);

    function handleActiveReturn() {
      if (
        !lowDataMode &&
        document.visibilityState === "visible" &&
        navigator.onLine !== false
      ) {
        refreshUnread();
      }
    }

    window.addEventListener("online", handleActiveReturn);
    window.addEventListener("farmguard:notifications-changed", refreshUnread);
    document.addEventListener("visibilitychange", handleActiveReturn);

    return () => {
      if (interval) window.clearInterval(interval);
      window.removeEventListener("online", handleActiveReturn);
      window.removeEventListener(
        "farmguard:notifications-changed",
        refreshUnread
      );
      document.removeEventListener("visibilitychange", handleActiveReturn);
    };
  }, [isAuthenticated, user, lowDataMode, refreshUnread]);

  if (!isAuthenticated || !user) return null;

  const targetPath =
    user.role === "farmer" ? "/farmer/notifications" : "/buyer/notifications";

  return (
    <div className="inline-flex items-center gap-1">
      <button
        type="button"
        onClick={() => navigate(targetPath)}
        aria-label={`${t("notificationsBellLabel")} (${unreadCount})`}
        className="relative inline-flex min-h-10 cursor-pointer items-center justify-center rounded-2xl border-2 border-green-700 bg-white px-3 py-1.5 text-green-950 hover:bg-green-100 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-green-900"
      >
        <Bell className="h-5 w-5 text-green-800" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 py-0.5 text-xs font-extrabold text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>
      {lowDataMode && (
        <button
          type="button"
          onClick={refreshUnread}
          aria-label={t("lowDataBellManualRefreshHint")}
          title={t("lowDataBellManualRefreshHint")}
          className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-2xl border border-green-300 bg-white px-2.5 py-1.5 text-green-900 hover:bg-green-100"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
