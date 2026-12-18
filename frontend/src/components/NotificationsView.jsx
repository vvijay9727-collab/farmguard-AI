import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Bell, CheckCheck } from "lucide-react";
import { useTranslation } from "../hooks/useTranslation";
import { formatLocalizedDate } from "../services/farmService";
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../services/notificationService";
import { formatNotificationText } from "../utils/notificationFormatter";
import { BigButton } from "./BigButton";

export function NotificationsView({ role }) {
  const { t, language } = useTranslation();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState("");

  const dashboardPath =
    role === "farmer" ? "/farmer/dashboard" : "/buyer/dashboard";
  const backLabel =
    role === "farmer" ? t("backToDashboard") : t("backToBuyerDashboard");

  const loadPage = useCallback(
    async (pageNum, { append = false } = {}) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setError("");

      try {
        const data = await listNotifications({ page: pageNum, limit: 15 });
        const items = data.notifications || [];
        setNotifications((prev) => (append ? [...prev, ...items] : items));
        setUnreadCount(data.unreadCount ?? 0);
        setPage(data.pagination?.page || pageNum);
        setTotalPages(data.pagination?.totalPages || 1);
      } catch (err) {
        setError(err.message || t("errLoadNotifications"));
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [t]
  );

  useEffect(() => {
    loadPage(1, { append: false });
  }, [loadPage]);

  async function handleNotificationClick(item) {
    if (!item.readAt) {
      try {
        await markNotificationRead(item.id);
        setNotifications((prev) =>
          prev.map((n) =>
            n.id === item.id ? { ...n, readAt: new Date().toISOString() } : n
          )
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // Navigate anyway if link exists
      }
    }
    if (item.link) {
      navigate(item.link);
    }
  }

  async function handleMarkAllRead() {
    setMarkingAll(true);
    setError("");
    try {
      await markAllNotificationsRead();
      const nowIso = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((n) => (n.readAt ? n : { ...n, readAt: nowIso }))
      );
      setUnreadCount(0);
    } catch (err) {
      setError(err.message || t("errLoadNotifications"));
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BigButton
          variant="secondary"
          icon={ArrowLeft}
          onClick={() => navigate(dashboardPath)}
        >
          {backLabel}
        </BigButton>

        {unreadCount > 0 && (
          <BigButton
            icon={CheckCheck}
            disabled={markingAll}
            onClick={handleMarkAllRead}
          >
            {markingAll ? t("pleaseWait") : t("markAllReadButton")}
          </BigButton>
        )}
      </div>

      <section className="rounded-3xl border-2 border-green-300 bg-green-50 p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-green-700 text-white">
            <Bell className="h-7 w-7" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-green-950 sm:text-3xl">
              {t("notificationsPageTitle")}
            </h1>
            <p className="mt-1 text-base text-slate-800">
              {t("notificationsPageSubtitle")}
            </p>
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border-2 border-red-400 bg-red-50 px-4 py-3 text-base font-bold text-red-900"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-3xl border-2 border-green-200 bg-green-50 p-8 text-center text-lg font-bold text-green-950">
          {t("loadingNotifications")}
        </div>
      ) : notifications.length === 0 ? (
        <div className="rounded-3xl border-2 border-green-200 bg-green-50 p-8 text-center">
          <Bell className="mx-auto h-12 w-12 text-green-700" aria-hidden="true" />
          <p className="mt-3 text-xl font-extrabold text-green-950">
            {t("emptyNotificationsTitle")}
          </p>
          <p className="mt-2 text-base text-slate-800">
            {t("emptyNotificationsHint")}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map((item) => {
            const isUnread = !item.readAt;
            const renderedText = formatNotificationText(item, t);

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNotificationClick(item)}
                className={[
                  "flex w-full cursor-pointer items-start justify-between gap-4 rounded-3xl border-2 p-5 text-left transition",
                  isUnread
                    ? "border-green-700 bg-green-50 shadow-xs hover:bg-green-100/70"
                    : "border-green-200 bg-white hover:border-green-400",
                ].join(" ")}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {isUnread && (
                      <span className="rounded-full bg-green-700 px-2.5 py-0.5 text-xs font-extrabold text-white">
                        {t("unreadDotLabel")}
                      </span>
                    )}
                    <span className="text-xs font-semibold text-slate-600">
                      {formatLocalizedDate(item.createdAt, language)}
                    </span>
                  </div>

                  <p
                    className={[
                      "text-base sm:text-lg",
                      isUnread
                        ? "font-extrabold text-green-950"
                        : "font-medium text-slate-800",
                    ].join(" ")}
                  >
                    {renderedText}
                  </p>
                </div>
              </button>
            );
          })}

          {page < totalPages && (
            <div className="pt-3 text-center">
              <BigButton
                variant="secondary"
                disabled={loadingMore}
                onClick={() => loadPage(page + 1, { append: true })}
              >
                {loadingMore ? t("pleaseWait") : t("loadMoreButton")}
              </BigButton>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
