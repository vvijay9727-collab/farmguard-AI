import { Clock, CloudOff } from "lucide-react";
import { useTranslation } from "../hooks/useTranslation";

export function OfflineNoticeBar({
  fromCache = false,
  savedAt = null,
  isMarketplace = false,
}) {
  const { t, language } = useTranslation();

  if (!fromCache && !savedAt) return null;

  function formatSavedTime(value) {
    if (!value) return "";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "";
    const localeMap = { en: "en-IN", te: "te-IN", hi: "hi-IN" };
    return d.toLocaleString(localeMap[language] || "en-IN", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  const timeText = formatSavedTime(savedAt);

  if (fromCache) {
    return (
      <div
        role="status"
        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-amber-300 bg-amber-50 px-4 py-3 text-sm font-extrabold text-amber-950"
      >
        <span className="inline-flex items-center gap-2">
          <CloudOff className="h-4 w-4 shrink-0 text-amber-800" aria-hidden="true" />
          {isMarketplace ? t("offlineMarketplaceOlderLabel") : t("offlineOlderSavedLabel")}
        </span>
        {timeText && (
          <span className="text-xs font-bold text-amber-900">
            {t("offlineSavedAtLabel").replace("{time}", timeText)}
          </span>
        )}
      </div>
    );
  }

  return (
    <p className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600">
      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{t("offlineSavedAtLabel").replace("{time}", timeText)}</span>
    </p>
  );
}
