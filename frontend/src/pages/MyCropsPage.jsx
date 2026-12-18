import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Edit3,
  FileText,
  MapPin,
  MapPinned,
  Plus,
  Sprout,
  Trash2,
} from "lucide-react";
import { useTranslation } from "../hooks/useTranslation";
import {
  deleteCrop,
  formatLocalizedDate,
  listMyCrops,
} from "../services/farmService";
import { BigButton } from "../components/BigButton";
import { OfflineNoticeBar } from "../components/OfflineNoticeBar";

export function MyCropsPage() {
  const { t, language } = useTranslation();
  const navigate = useNavigate();

  const [crops, setCrops] = useState([]);
  const [cacheMeta, setCacheMeta] = useState({ fromCache: false, savedAt: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState(() => {
    try {
      const msg = window.sessionStorage.getItem("fg_crop_flash") || "";
      window.sessionStorage.removeItem("fg_crop_flash");
      return msg;
    } catch {
      return "";
    }
  });
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadCrops() {
      setLoading(true);
      setError("");
      try {
        const items = await listMyCrops();
        if (active) {
          setCrops(items);
          setCacheMeta({
            fromCache: Boolean(items._fromCache),
            savedAt: items._savedAt || null,
          });
        }
      } catch (err) {
        if (active) setError(err.message || t("errLoadCrops"));
      } finally {
        if (active) setLoading(false);
      }
    }
    loadCrops();
    function onSynced() {
      loadCrops();
    }
    window.addEventListener("farmguard:sync-completed", onSynced);
    return () => {
      active = false;
      window.removeEventListener("farmguard:sync-completed", onSynced);
    };
  }, [t]);

  async function handleDeleteCrop(crop) {
    setDeleting(true);
    setError("");
    setStatusMessage("");
    try {
      const res = await deleteCrop(crop.id, {
        baseVersion: crop.version ?? 1,
        displayLabel: crop.cropName,
      });
      if (res._queuedOffline) {
        setCrops((prev) =>
          prev.map((item) =>
            item.id === crop.id
              ? { ...item, _isOfflineDeleting: true, _isOfflinePending: true }
              : item
          )
        );
        setStatusMessage(t("offlineFormQueuedMsg"));
      } else {
        setCrops((prev) => prev.filter((item) => item.id !== crop.id));
        setStatusMessage(t("cropDeletedMsg"));
      }
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err.message || t("errDeleteCrop"));
      setConfirmDeleteId(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BigButton
          variant="secondary"
          icon={ArrowLeft}
          onClick={() => navigate("/farmer/dashboard")}
        >
          {t("backToDashboard")}
        </BigButton>

        <div className="flex flex-wrap gap-3">
          <BigButton
            variant="secondary"
            icon={MapPinned}
            onClick={() => navigate("/farmer/farm")}
          >
            {t("manageFarmButton")}
          </BigButton>

          <BigButton
            icon={Plus}
            onClick={() => navigate("/farmer/crops/new")}
          >
            {t("addCropButton")}
          </BigButton>
        </div>
      </div>

      <section className="rounded-3xl border-2 border-green-300 bg-green-50 p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-green-700 text-white">
            <Sprout className="h-7 w-7" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-green-950 sm:text-3xl">
              {t("myCropsTitle")}
            </h1>
            <p className="mt-1 text-base text-slate-800">
              {t("myCropsSubtitle")}
            </p>
          </div>
        </div>
      </section>

      <OfflineNoticeBar fromCache={cacheMeta.fromCache} savedAt={cacheMeta.savedAt} />

      {statusMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border-2 border-green-400 bg-green-50 px-4 py-3 text-base font-bold text-green-950"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-green-700" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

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
          {t("loadingCrops")}
        </div>
      ) : crops.length === 0 ? (
        <div className="rounded-3xl border-2 border-green-200 bg-green-50 p-8 text-center">
          <Sprout
            className="mx-auto h-12 w-12 text-green-700"
            aria-hidden="true"
          />
          <p className="mt-3 text-xl font-extrabold text-green-950">
            {t("emptyCropsTitle")}
          </p>
          <p className="mt-2 text-base text-slate-800">{t("emptyCropsHint")}</p>
          <div className="mt-5 flex justify-center">
            <BigButton
              icon={Plus}
              onClick={() => navigate("/farmer/crops/new")}
            >
              {t("addCropButton")}
            </BigButton>
          </div>
        </div>
      ) : (
        <div className="grid gap-5">
          {crops.map((crop) => {
            const isHarvested = crop.status === "harvested";
            const isConfirming = confirmDeleteId === crop.id;

            return (
              <article
                key={crop.id}
                className="rounded-3xl border-2 border-green-300 bg-white p-6 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-3">
                      <h2 className="text-2xl font-extrabold text-green-950">
                        {crop.cropName}
                      </h2>
                      {crop._isOfflinePending && (
                        <span className="rounded-full border border-amber-400 bg-amber-100 px-3 py-0.5 text-xs font-extrabold text-amber-950">
                          {t("offlineSavedBadge")}
                        </span>
                      )}
                      <span
                        className={[
                          "rounded-full px-3.5 py-1 text-sm font-bold",
                          isHarvested
                            ? "bg-amber-100 text-amber-950 border border-amber-300"
                            : "bg-green-100 text-green-950 border border-green-300",
                        ].join(" ")}
                      >
                        {isHarvested ? t("statusHarvested") : t("statusGrowing")}
                      </span>
                    </div>

                    {crop.variety && (
                      <p className="text-base font-semibold text-slate-700">
                        {crop.variety}
                      </p>
                    )}

                    {crop.farm?.farmName && (
                      <p className="flex items-center gap-2 text-base font-semibold text-slate-800">
                        <MapPin className="h-5 w-5 text-green-700" aria-hidden="true" />
                        <span>
                          {crop.farm.farmName} ({crop.farm.location})
                        </span>
                      </p>
                    )}

                    <div className="flex flex-wrap gap-4 text-base text-slate-800">
                      <p className="flex items-center gap-2 font-medium">
                        <Calendar className="h-5 w-5 text-green-700" aria-hidden="true" />
                        <span>
                          {t("plantingDateLabel")}:{" "}
                          {formatLocalizedDate(crop.plantingDate, language)}
                        </span>
                      </p>
                      <p className="flex items-center gap-2 font-medium">
                        <Calendar className="h-5 w-5 text-green-700" aria-hidden="true" />
                        <span>
                          {t("expectedHarvestDateLabel")}:{" "}
                          {formatLocalizedDate(crop.expectedHarvestDate, language)}
                        </span>
                      </p>
                    </div>

                    {crop.notes && (
                      <p className="flex items-start gap-2 text-base text-slate-700">
                        <FileText
                          className="mt-0.5 h-5 w-5 shrink-0 text-green-700"
                          aria-hidden="true"
                        />
                        <span>{crop.notes}</span>
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <BigButton
                      variant="secondary"
                      icon={Edit3}
                      onClick={() => navigate(`/farmer/crops/${crop.id}/edit`)}
                    >
                      {t("editCropButton")}
                    </BigButton>

                    <BigButton
                      variant="subtle"
                      icon={Trash2}
                      onClick={() => setConfirmDeleteId(crop.id)}
                      className="border-red-300 bg-red-50 text-red-900 hover:bg-red-100"
                    >
                      {t("deleteCropButton")}
                    </BigButton>
                  </div>
                </div>

                {isConfirming && (
                  <div className="mt-5 rounded-2xl border-2 border-red-300 bg-red-50 p-4">
                    <p className="text-lg font-bold text-red-950">
                      {t("confirmDeleteCropTitle")}
                    </p>
                    <p className="mt-1 text-base text-red-900">
                      {t("confirmDeleteCropBody")}
                    </p>
                    <div className="mt-4 flex flex-wrap gap-3">
                      <BigButton
                        disabled={deleting}
                        onClick={() => handleDeleteCrop(crop)}
                        className="border-red-800 bg-red-700 text-white hover:bg-red-800"
                      >
                        {deleting ? t("pleaseWait") : t("confirmDeleteYes")}
                      </BigButton>
                      <BigButton
                        variant="secondary"
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        {t("cancelButton")}
                      </BigButton>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
