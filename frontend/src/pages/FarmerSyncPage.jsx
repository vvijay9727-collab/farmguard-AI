import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  CloudUpload,
  Loader2,
  RefreshCw,
  Trash2,
  XCircle,
} from "lucide-react";
import { useConnection } from "../context/ConnectionContext";
import { useTranslation } from "../hooks/useTranslation";
import { listSyncQueue, removeSyncQueueItem } from "../offline/offlineDb";
import {
  resolveConflictKeepMine,
  resolveConflictKeepServer,
} from "../offline/syncEngine";

function getOpTitleKey(item) {
  return `syncOp_${item.entity}_${item.operation}`;
}

function summarizeRecordFields(entity, data = {}) {
  if (!data) return [];
  if (entity === "farm") {
    return [
      ["Farm", data.farmName],
      ["Location", data.location],
      ["Area", data.area !== undefined ? `${data.area} ${data.areaUnit || ""}` : ""],
    ].filter(([, v]) => v !== undefined && v !== null && v !== "");
  }
  if (entity === "crop") {
    return [
      ["Crop", data.cropName],
      ["Status", data.status],
      ["Harvest", data.expectedHarvestDate ? String(data.expectedHarvestDate).slice(0, 10) : ""],
      ["Notes", data.notes],
    ].filter(([, v]) => v !== undefined && v !== null && v !== "");
  }
  if (entity === "product") {
    return [
      ["Product", data.productName],
      ["Quantity", data.quantity !== undefined ? `${data.quantity} ${data.unit || ""}` : ""],
      ["Price", data.pricePerUnit !== undefined ? `₹${data.pricePerUnit}` : ""],
      ["Status", data.availability],
      ["Location", data.location],
    ].filter(([, v]) => v !== undefined && v !== null && v !== "");
  }
  return [];
}

export function FarmerSyncPage() {
  const { t, language } = useTranslation();
  const navigate = useNavigate();
  const { isOffline, syncingNow, triggerSync, refreshCounts } = useConnection();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [confirmDiscardId, setConfirmDiscardId] = useState(null);
  const [reviewItem, setReviewItem] = useState(null);
  const [resolving, setResolving] = useState(false);

  const loadQueue = useCallback(async () => {
    try {
      const list = await listSyncQueue();
      setItems([...list].reverse());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQueue();
    function onSyncChanged() {
      loadQueue();
    }
    window.addEventListener("farmguard:sync-changed", onSyncChanged);
    return () => {
      window.removeEventListener("farmguard:sync-changed", onSyncChanged);
    };
  }, [loadQueue]);

  async function handleDiscard(clientId) {
    await removeSyncQueueItem(clientId);
    setConfirmDiscardId(null);
    if (reviewItem?.clientId === clientId) setReviewItem(null);
    await refreshCounts();
    await loadQueue();
  }

  async function handleKeepMine(item) {
    setResolving(true);
    try {
      if (item.operation === "delete") {
        // Update baseVersion to latest server version so delete proceeds explicitly
        const { updateSyncQueueItem } = await import("../offline/offlineDb");
        await updateSyncQueueItem(item.clientId, {
          baseVersion: item.serverData?.version ?? null,
          status: "pending",
          lastError: "",
        });
        await triggerSync({ onlyClientId: item.clientId });
      } else {
        await resolveConflictKeepMine(item.clientId);
      }
      setReviewItem(null);
      await refreshCounts();
      await loadQueue();
    } finally {
      setResolving(false);
    }
  }

  async function handleKeepServer(item) {
    setResolving(true);
    try {
      await resolveConflictKeepServer(item.clientId);
      setReviewItem(null);
      await refreshCounts();
      await loadQueue();
    } finally {
      setResolving(false);
    }
  }

  function formatTime(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const localeMap = { en: "en-IN", te: "te-IN", hi: "hi-IN" };
    return d.toLocaleString(localeMap[language] || "en-IN", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  const waitingItems = items.filter((i) => i.status !== "synced");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate("/farmer/dashboard")}
          className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-2xl border-2 border-green-300 bg-white px-4 py-2 text-base font-extrabold text-green-950 hover:bg-green-50"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>{t("backToDashboard")}</span>
        </button>

        {waitingItems.length > 0 && (
          <button
            type="button"
            disabled={isOffline || syncingNow}
            onClick={() => triggerSync({ includeFailed: true })}
            className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-2xl bg-green-800 px-5 py-2.5 text-base font-extrabold text-white shadow-sm hover:bg-green-900 disabled:cursor-not-allowed disabled:bg-slate-400"
          >
            <RefreshCw
              className={`h-5 w-5 ${syncingNow ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>{t("syncTryAgainAllBtn")}</span>
          </button>
        )}
      </div>

      <section className="rounded-3xl border-2 border-green-300 bg-green-50 p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-green-800 text-white">
            <CloudUpload className="h-7 w-7" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-green-950 sm:text-3xl">
              {t("syncStatusTitle")}
            </h1>
            <p className="mt-1 text-base text-slate-800">
              {t("syncStatusSubtitle")}
            </p>
          </div>
        </div>
      </section>

      {/* Conflict Review Panel */}
      {reviewItem && (
        <section
          aria-label={t("conflictReviewTitle")}
          className="space-y-4 rounded-3xl border-2 border-amber-400 bg-amber-50 p-6 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-1 h-7 w-7 shrink-0 text-amber-800" aria-hidden="true" />
            <div>
              <h2 className="text-2xl font-extrabold text-amber-950">
                {t("conflictReviewTitle")}
              </h2>
              <p className="mt-1 text-base font-semibold text-amber-900">
                {t("conflictReviewSubtitle")}
              </p>
            </div>
          </div>

          {reviewItem.entity === "product" &&
            reviewItem.serverData &&
            reviewItem.payload?.quantity !== undefined &&
            Number(reviewItem.payload.quantity) !== Number(reviewItem.serverData.quantity) && (
              <p className="rounded-2xl border border-amber-300 bg-white p-3.5 text-sm font-extrabold text-amber-950">
                {t("conflictStockChangedNote")}
              </p>
            )}

          {reviewItem.operation === "delete" && (
            <p className="rounded-2xl border border-red-300 bg-white p-3.5 text-sm font-extrabold text-red-900">
              {t("conflictDeleteChangedWarning")}
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border-2 border-green-300 bg-white p-4">
              <h3 className="text-base font-extrabold text-green-950">
                {t("conflictPhoneVersion")}
              </h3>
              {reviewItem.operation === "delete" ? (
                <p className="mt-2 text-base font-bold text-red-800">
                  {t(getOpTitleKey(reviewItem))} — {reviewItem.displayLabel}
                </p>
              ) : (
                <dl className="mt-2 space-y-1.5 text-sm">
                  {summarizeRecordFields(reviewItem.entity, reviewItem.payload).map(
                    ([k, v]) => (
                      <div key={k} className="flex justify-between gap-2">
                        <dt className="font-bold text-slate-600">{k}:</dt>
                        <dd className="font-extrabold text-green-950">{String(v)}</dd>
                      </div>
                    )
                  )}
                </dl>
              )}
            </div>

            <div className="rounded-2xl border-2 border-slate-300 bg-white p-4">
              <h3 className="text-base font-extrabold text-slate-900">
                {t("conflictServerVersion")}
              </h3>
              <dl className="mt-2 space-y-1.5 text-sm">
                {summarizeRecordFields(reviewItem.entity, reviewItem.serverData).map(
                  ([k, v]) => (
                    <div key={k} className="flex justify-between gap-2">
                      <dt className="font-bold text-slate-600">{k}:</dt>
                      <dd className="font-extrabold text-slate-900">{String(v)}</dd>
                    </div>
                  )
                )}
              </dl>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={resolving || isOffline}
              onClick={() => handleKeepMine(reviewItem)}
              className="min-h-12 cursor-pointer rounded-2xl bg-green-800 px-5 py-2.5 text-base font-extrabold text-white hover:bg-green-900 disabled:opacity-60"
            >
              {reviewItem.operation === "delete"
                ? t("conflictConfirmServerDelete")
                : t("conflictKeepMine")}
            </button>
            <button
              type="button"
              disabled={resolving}
              onClick={() => handleKeepServer(reviewItem)}
              className="min-h-12 cursor-pointer rounded-2xl border-2 border-green-700 bg-white px-5 py-2.5 text-base font-extrabold text-green-950 hover:bg-green-50 disabled:opacity-60"
            >
              {t("conflictKeepServer")}
            </button>
            <button
              type="button"
              onClick={() => setReviewItem(null)}
              className="min-h-12 cursor-pointer rounded-2xl border-2 border-slate-300 bg-white px-5 py-2.5 text-base font-extrabold text-slate-800 hover:bg-slate-50"
            >
              {t("conflictDecideLater")}
            </button>
          </div>
        </section>
      )}

      {loading ? (
        <div className="rounded-3xl border-2 border-green-200 bg-white p-8 text-center text-lg font-bold text-green-950">
          {t("pleaseWait")}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-3xl border-2 border-green-200 bg-white p-8 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-green-700" aria-hidden="true" />
          <h2 className="mt-3 text-xl font-extrabold text-green-950">
            {t("syncEmptyTitle")}
          </h2>
          <p className="mt-1 text-base text-slate-700">{t("syncEmptyBody")}</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => {
            const opTitleKey = getOpTitleKey(item);
            const opLabel =
              t(opTitleKey) !== opTitleKey ? t(opTitleKey) : `${item.entity} ${item.operation}`;

            let stateLabel = t("syncStatePending");
            let stateClass = "border-amber-300 bg-amber-100 text-amber-950";
            let StateIcon = Clock;

            if (item.status === "syncing") {
              stateLabel = t("syncStateSyncing");
              stateClass = "border-blue-300 bg-blue-100 text-blue-950";
              StateIcon = Loader2;
            } else if (item.status === "synced") {
              stateLabel = t("syncStateSynced");
              stateClass = "border-green-400 bg-green-100 text-green-950";
              StateIcon = CheckCircle2;
            } else if (item.status === "failed") {
              stateLabel = t("syncStateFailed");
              stateClass = "border-red-300 bg-red-100 text-red-950";
              StateIcon = XCircle;
            } else if (item.status === "conflict") {
              stateLabel = t("syncStateConflict");
              stateClass = "border-amber-400 bg-amber-200 text-amber-950";
              StateIcon = AlertTriangle;
            }

            return (
              <li
                key={item.clientId}
                className="rounded-3xl border-2 border-green-200 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold ${stateClass}`}
                      >
                        <StateIcon
                          className={`h-4 w-4 ${
                            item.status === "syncing" ? "animate-spin" : ""
                          }`}
                          aria-hidden="true"
                        />
                        {stateLabel}
                      </span>
                      <span className="text-xs font-bold text-slate-600">
                        {formatTime(item.createdAt)}
                      </span>
                    </div>

                    <h3 className="mt-2 text-lg font-extrabold text-green-950">
                      {opLabel}
                      {item.displayLabel ? ` — ${item.displayLabel}` : ""}
                    </h3>

                    {item.lastError && (
                      <p className="mt-1 text-sm font-bold text-red-800">
                        {item.lastError}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {item.status === "conflict" && (
                      <button
                        type="button"
                        onClick={() => setReviewItem(item)}
                        className="min-h-11 cursor-pointer rounded-xl bg-amber-600 px-4 py-2 text-sm font-extrabold text-white hover:bg-amber-700"
                      >
                        {t("syncOpenReviewBtn")}
                      </button>
                    )}

                    {(item.status === "failed" || item.status === "pending") && (
                      <button
                        type="button"
                        disabled={isOffline || syncingNow}
                        onClick={() =>
                          triggerSync({ includeFailed: true, onlyClientId: item.clientId })
                        }
                        className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-green-800 px-4 py-2 text-sm font-extrabold text-white hover:bg-green-900 disabled:opacity-60"
                      >
                        <RefreshCw className="h-4 w-4" aria-hidden="true" />
                        <span>{t("syncRetryBtn")}</span>
                      </button>
                    )}

                    {item.status !== "synced" && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDiscardId(
                            confirmDiscardId === item.clientId ? null : item.clientId
                          )
                        }
                        className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2 text-sm font-extrabold text-red-900 hover:bg-red-100"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        <span>{t("syncDiscardBtn")}</span>
                      </button>
                    )}
                  </div>
                </div>

                {confirmDiscardId === item.clientId && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-300 bg-red-50 p-3.5">
                    <p className="text-sm font-bold text-red-950">
                      {t("syncDiscardConfirm")}
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDiscardId(null)}
                        className="min-h-10 cursor-pointer rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-extrabold text-slate-800"
                      >
                        {t("cancelButton")}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDiscard(item.clientId)}
                        className="min-h-10 cursor-pointer rounded-xl bg-red-700 px-3.5 py-1.5 text-sm font-extrabold text-white hover:bg-red-800"
                      >
                        {t("syncDiscardBtn")}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
