import { useNavigate } from "react-router-dom";
import { ArrowRight, Bell } from "lucide-react";
import { useTranslation } from "../hooks/useTranslation";
import { formatLocalizedDate } from "../services/farmService";
import { markNotificationRead } from "../services/notificationService";
import { formatNotificationText } from "../utils/notificationFormatter";

export function RecentNotificationsCard({ notifications = [], viewAllTo }) {
  const { t, language } = useTranslation();
  const navigate = useNavigate();

  async function handleOpen(item) {
    if (!item.readAt) {
      try {
        await markNotificationRead(item.id);
      } catch {
        // Ignore transient failure
      }
    }
    navigate(item.link || viewAllTo);
  }

  return (
    <section className="rounded-3xl border-2 border-green-200 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Bell className="h-6 w-6 text-green-700" aria-hidden="true" />
          <h2 className="text-xl font-extrabold text-green-950">
            {t("recentNotificationsTitle")}
          </h2>
        </div>

        <button
          type="button"
          onClick={() => navigate(viewAllTo)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-2xl border border-green-300 bg-green-50 px-3.5 py-2 text-sm font-bold text-green-950 hover:bg-green-100"
        >
          <span>{t("viewAllNotificationsButton")}</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {notifications.length === 0 ? (
        <p className="mt-4 text-base text-slate-700">
          {t("emptyNotificationsTitle")}
        </p>
      ) : (
        <div className="mt-4 space-y-2.5">
          {notifications.map((item) => {
            const isUnread = !item.readAt;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleOpen(item)}
                className={[
                  "flex w-full cursor-pointer items-start justify-between gap-3 rounded-2xl border p-3.5 text-left transition",
                  isUnread
                    ? "border-green-600 bg-green-50 hover:bg-green-100/70"
                    : "border-green-200 bg-white hover:bg-green-50/40",
                ].join(" ")}
              >
                <div className="space-y-1">
                  <p
                    className={[
                      "text-sm sm:text-base",
                      isUnread
                        ? "font-extrabold text-green-950"
                        : "font-medium text-slate-800",
                    ].join(" ")}
                  >
                    {formatNotificationText(item, t)}
                  </p>
                  <span className="block text-xs text-slate-600">
                    {formatLocalizedDate(item.createdAt, language)}
                  </span>
                </div>
                {isUnread && (
                  <span className="shrink-0 rounded-full bg-green-700 px-2 py-0.5 text-[11px] font-extrabold text-white">
                    {t("unreadDotLabel")}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
