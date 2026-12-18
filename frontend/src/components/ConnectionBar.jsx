import { useNavigate } from "react-router-dom";
import { AlertTriangle, CloudUpload, Gauge, RefreshCw, SignalLow, Wifi, WifiOff, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useConnection } from "../context/ConnectionContext";
import { useLowData } from "../context/LowDataContext";
import { useTranslation } from "../hooks/useTranslation";

export function ConnectionBar() {
  const { user, isAuthenticated } = useAuth();
  const {
    status,
    queueCounts,
    syncingNow,
    syncReauthRequired,
    syncToast,
    checkConnection,
  } = useConnection();
  const {
    lowDataMode,
    suggestLowData,
    setLowDataEnabled,
    toggleLowDataMode,
    dismissSuggestion,
  } = useLowData();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const isFarmer = isAuthenticated && user?.role === "farmer";
  const waitingCount = queueCounts?.totalWaiting || 0;

  const badgeStyle =
    status === "offline"
      ? "border-red-300 bg-red-50 text-red-950"
      : status === "slow"
        ? "border-amber-300 bg-amber-50 text-amber-950"
        : "border-green-300 bg-green-50 text-green-950";

  const StatusIcon =
    status === "offline" ? WifiOff : status === "slow" ? Gauge : Wifi;

  const label =
    status === "offline"
      ? t("connOffline")
      : status === "slow"
        ? t("connSlow")
        : t("connOnline");

  return (
    <div className="border-b border-green-100 bg-white">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 px-4 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => checkConnection()}
            title={t("connCheckAgain")}
            className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border-2 px-3.5 py-1 text-sm font-extrabold transition ${badgeStyle}`}
          >
            <StatusIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </button>

          {isFarmer && waitingCount > 0 && (
            <button
              type="button"
              onClick={() => navigate("/farmer/sync")}
              className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border-2 border-amber-400 bg-amber-100 px-3.5 py-1 text-sm font-extrabold text-amber-950 hover:bg-amber-200"
            >
              {syncingNow ? (
                <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <CloudUpload className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {t("connPendingCount").replace("{count}", String(waitingCount))}
              </span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleLowDataMode}
            aria-pressed={lowDataMode}
            className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border-2 px-3 py-1 text-xs font-extrabold sm:text-sm ${
              lowDataMode
                ? "border-amber-600 bg-amber-100 text-amber-950"
                : "border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100"
            }`}
          >
            <SignalLow className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {lowDataMode ? t("lowDataModeLabel") : t("normalModeLabel")}
            </span>
          </button>

          {isFarmer && waitingCount === 0 && (
            <button
              type="button"
              onClick={() => navigate("/farmer/sync")}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-green-200 bg-green-50 px-3 py-1 text-xs font-extrabold text-green-950 hover:bg-green-100 sm:text-sm"
            >
              <CloudUpload className="h-4 w-4" aria-hidden="true" />
              <span>{t("syncStatusTitle")}</span>
            </button>
          )}
        </div>
      </div>

      {suggestLowData && (
        <div
          role="status"
          className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-sm font-bold text-amber-950"
        >
          <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2">
            <span>{t("lowDataSuggestionBanner")}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setLowDataEnabled(true)}
                className="min-h-9 cursor-pointer rounded-xl bg-amber-700 px-3 py-1 text-xs font-extrabold text-white hover:bg-amber-800"
              >
                {t("lowDataToggleSwitchToLow")}
              </button>
              <button
                type="button"
                onClick={dismissSuggestion}
                aria-label={t("pwaDismissBtn")}
                className="inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center rounded-xl border border-amber-300 bg-white text-amber-900"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {syncReauthRequired && (
        <div
          role="alert"
          className="border-t border-red-200 bg-red-50 px-4 py-2 text-center text-sm font-extrabold text-red-900"
        >
          <AlertTriangle className="mr-1.5 inline h-4 w-4" aria-hidden="true" />
          {t("syncReauthRequired")}
        </div>
      )}

      {syncToast && (
        <div
          role="status"
          className="border-t border-green-200 bg-green-50 px-4 py-2 text-center text-sm font-extrabold text-green-900"
        >
          {t(syncToast)}
        </div>
      )}
    </div>
  );
}
