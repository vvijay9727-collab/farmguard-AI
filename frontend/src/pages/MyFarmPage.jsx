import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Crosshair,
  Edit3,
  MapPin,
  MapPinned,
  Plus,
  Ruler,
  Trash2,
} from "lucide-react";
import { useTranslation } from "../hooks/useTranslation";
import {
  createFarm,
  deleteFarm,
  listMyFarms,
  updateFarm,
} from "../services/farmService";
import { BigButton } from "../components/BigButton";
import { OfflineNoticeBar } from "../components/OfflineNoticeBar";

export function MyFarmPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [farms, setFarms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingFarmId, setEditingFarmId] = useState(null);
  const [editingFarmVersion, setEditingFarmVersion] = useState(null);
  const [cacheMeta, setCacheMeta] = useState({ fromCache: false, savedAt: null });
  const [farmName, setFarmName] = useState("");
  const [location, setLocation] = useState("");
  const [latitude, setLatitude] = useState(null);
  const [longitude, setLongitude] = useState(null);
  const [gettingGps, setGettingGps] = useState(false);
  const [gpsStatusMsg, setGpsStatusMsg] = useState("");
  const [gpsErrorMsg, setGpsErrorMsg] = useState("");
  const [area, setArea] = useState("");
  const [areaUnit, setAreaUnit] = useState("acre");
  const [saving, setSaving] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deleting, setDeleting] = useState(false);

  async function fetchFarms() {
    setLoading(true);
    setLoadError("");
    try {
      const items = await listMyFarms();
      setFarms(items);
      setCacheMeta({
        fromCache: Boolean(items._fromCache),
        savedAt: items._savedAt || null,
      });
    } catch (err) {
      setLoadError(err.message || t("errLoadFarms"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchFarms();
    function onSynced() {
      fetchFarms();
    }
    window.addEventListener("farmguard:sync-completed", onSynced);
    return () => {
      window.removeEventListener("farmguard:sync-completed", onSynced);
    };
  }, []);

  function openAddForm() {
    setEditingFarmId(null);
    setEditingFarmVersion(null);
    setFarmName("");
    setLocation("");
    setLatitude(null);
    setLongitude(null);
    setGpsStatusMsg("");
    setGpsErrorMsg("");
    setArea("");
    setAreaUnit("acre");
    setActionError("");
    setActionMessage("");
    setShowForm(true);
  }

  function openEditForm(farm) {
    setEditingFarmId(farm.id);
    setEditingFarmVersion(farm.version ?? 1);
    setFarmName(farm.farmName || "");
    setLocation(farm.location || "");
    setLatitude(farm.latitude ?? null);
    setLongitude(farm.longitude ?? null);
    setGpsStatusMsg("");
    setGpsErrorMsg("");
    setArea(String(farm.area ?? ""));
    setAreaUnit(farm.areaUnit || "acre");
    setActionError("");
    setActionMessage("");
    setShowForm(true);
  }

  function handleUseCurrentLocation() {
    setGpsErrorMsg("");
    setGpsStatusMsg("");
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsErrorMsg(t("farmGpsUnavailable"));
      return;
    }

    setGettingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lon = Number(pos.coords.longitude.toFixed(4));
        setLatitude(lat);
        setLongitude(lon);
        setGpsStatusMsg(
          t("farmGpsSuccess")
            .replace("{lat}", String(lat))
            .replace("{lon}", String(lon))
        );
        if (!location.trim()) {
          setLocation(`${lat}, ${lon}`);
        }
        setGettingGps(false);
      },
      (err) => {
        setGettingGps(false);
        if (err?.code === 1) {
          setGpsErrorMsg(t("farmGpsDenied"));
        } else {
          setGpsErrorMsg(t("farmGpsUnavailable"));
        }
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  }

  function closeForm() {
    setShowForm(false);
    setEditingFarmId(null);
    setActionError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setActionError("");
    setActionMessage("");

    if (farmName.trim().length < 2) {
      setActionError(t("errFarmName"));
      return;
    }
    if (location.trim().length < 2) {
      setActionError(t("errFarmLocation"));
      return;
    }
    const numericArea = Number(area);
    if (!Number.isFinite(numericArea) || numericArea <= 0) {
      setActionError(t("errFarmArea"));
      return;
    }

    setSaving(true);
    try {
      const payload = {
        farmName: farmName.trim(),
        location: location.trim(),
        area: numericArea,
        areaUnit,
      };
      if (latitude !== null && longitude !== null) {
        payload.latitude = latitude;
        payload.longitude = longitude;
      }

      if (editingFarmId) {
        const updated = await updateFarm(editingFarmId, {
          ...payload,
          baseVersion: editingFarmVersion,
        });
        setFarms((prev) =>
          prev.map((item) => (item.id === editingFarmId ? updated : item))
        );
        setActionMessage(
          updated._queuedOffline
            ? t("offlineFormQueuedMsg")
            : updated.latitude != null && updated.longitude != null
              ? t("farmUpdatedMsg")
              : t("farmCoordsNotFoundHint")
        );
      } else {
        const created = await createFarm(payload);
        setFarms((prev) => [created, ...prev]);
        setActionMessage(
          created._queuedOffline
            ? t("offlineFormQueuedMsg")
            : created.latitude != null && created.longitude != null
              ? t("farmSavedMsg")
              : t("farmCoordsNotFoundHint")
        );
      }
      setShowForm(false);
      setEditingFarmId(null);
      setEditingFarmVersion(null);
    } catch (err) {
      if (err?.status === 409) {
        setActionError(err.message);
      } else {
        setActionError(err.message || t("errSaveFarm"));
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete(farmId) {
    setDeleting(true);
    setActionError("");
    setActionMessage("");
    try {
      await deleteFarm(farmId);
      setFarms((prev) => prev.filter((item) => item.id !== farmId));
      setConfirmDeleteId(null);
      setActionMessage(t("farmDeletedMsg"));
    } catch (err) {
      setActionError(err.message || t("errDeleteFarm"));
      setConfirmDeleteId(null);
    } finally {
      setDeleting(false);
    }
  }

  const inputClass =
    "mt-1.5 w-full rounded-2xl border-2 border-green-300 bg-white px-4 py-3 text-base text-slate-900 placeholder:text-slate-500 focus:border-green-700 focus:outline-none";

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

        {!showForm && (
          <BigButton icon={Plus} onClick={openAddForm}>
            {t("addFarmButton")}
          </BigButton>
        )}
      </div>

      <section className="rounded-3xl border-2 border-green-300 bg-green-50 p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-green-700 text-white">
            <MapPinned className="h-7 w-7" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-green-950 sm:text-3xl">
              {t("myFarmTitle")}
            </h1>
            <p className="mt-1 text-base text-slate-800">{t("myFarmSubtitle")}</p>
          </div>
        </div>
      </section>

      <OfflineNoticeBar fromCache={cacheMeta.fromCache} savedAt={cacheMeta.savedAt} />

      {actionMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border-2 border-green-400 bg-green-50 px-4 py-3 text-base font-bold text-green-950"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-green-700" aria-hidden="true" />
          <span>{actionMessage}</span>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="rounded-2xl border-2 border-red-400 bg-red-50 px-4 py-3 text-base font-bold text-red-900"
        >
          {actionError}
        </div>
      )}

      {showForm && (
        <section className="rounded-3xl border-2 border-green-300 bg-white p-6 shadow-sm">
          <h2 className="text-2xl font-extrabold text-green-950">
            {editingFarmId ? t("editFarmButton") : t("addFarmButton")}
          </h2>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
            <div>
              <label className="block text-base font-bold text-green-950">
                {t("farmNameLabel")}
              </label>
              <input
                type="text"
                value={farmName}
                onChange={(e) => setFarmName(e.target.value)}
                placeholder={t("farmNamePlaceholder")}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-base font-bold text-green-950">
                {t("farmLocationLabel")}
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => {
                  setLocation(e.target.value);
                  setLatitude(null);
                  setLongitude(null);
                  setGpsStatusMsg("");
                }}
                placeholder={t("farmLocationPlaceholder")}
                className={inputClass}
              />

              <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={gettingGps}
                  onClick={handleUseCurrentLocation}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border-2 border-green-700 bg-green-50 px-3.5 py-2 text-sm font-extrabold text-green-950 hover:bg-green-100 disabled:opacity-60"
                >
                  <Crosshair className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {gettingGps
                      ? t("farmGpsGetting")
                      : t("farmUseCurrentLocationBtn")}
                  </span>
                </button>

                {latitude !== null && longitude !== null && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-3 py-1 text-xs font-extrabold text-green-900">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("farmCoordsSaved")} ({latitude}, {longitude})
                  </span>
                )}
              </div>

              <p className="mt-1.5 text-xs font-semibold text-slate-600">
                {t("farmGpsPermissionHint")}
              </p>

              {gpsStatusMsg && (
                <p className="mt-1.5 text-sm font-bold text-green-800">
                  {gpsStatusMsg}
                </p>
              )}
              {gpsErrorMsg && (
                <p role="alert" className="mt-1.5 text-sm font-bold text-red-700">
                  {gpsErrorMsg}
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("farmAreaLabel")}
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder={t("farmAreaPlaceholder")}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("farmAreaUnitLabel")}
                </label>
                <select
                  value={areaUnit}
                  onChange={(e) => setAreaUnit(e.target.value)}
                  className={inputClass}
                >
                  <option value="acre">{t("unitAcre")}</option>
                  <option value="hectare">{t("unitHectare")}</option>
                </select>
              </div>
            </div>

            <div className="grid gap-3 pt-2 sm:grid-cols-2">
              <BigButton type="submit" disabled={saving} fullWidth>
                {saving
                  ? t("pleaseWait")
                  : editingFarmId
                    ? t("updateFarmButton")
                    : t("saveFarmButton")}
              </BigButton>

              <BigButton variant="secondary" onClick={closeForm} fullWidth>
                {t("cancelButton")}
              </BigButton>
            </div>
          </form>
        </section>
      )}

      {loading ? (
        <div className="rounded-3xl border-2 border-green-200 bg-green-50 p-8 text-center text-lg font-bold text-green-950">
          {t("loadingFarms")}
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="rounded-3xl border-2 border-red-400 bg-red-50 p-6 text-center text-lg font-bold text-red-900"
        >
          {loadError}
        </div>
      ) : farms.length === 0 ? (
        <div className="rounded-3xl border-2 border-green-200 bg-green-50 p-8 text-center">
          <p className="text-xl font-extrabold text-green-950">
            {t("emptyFarmsTitle")}
          </p>
          <p className="mt-2 text-base text-slate-800">{t("emptyFarmsHint")}</p>
        </div>
      ) : (
        <div className="grid gap-5">
          {farms.map((farm) => {
            const unitLabel =
              farm.areaUnit === "hectare" ? t("unitHectare") : t("unitAcre");
            const isConfirming = confirmDeleteId === farm.id;

            return (
              <article
                key={farm.id}
                className="rounded-3xl border-2 border-green-300 bg-white p-6 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-2">
                    <h3 className="flex flex-wrap items-center gap-2 text-2xl font-extrabold text-green-950">
                      <span>{farm.farmName}</span>
                      {farm._isOfflinePending && (
                        <span className="rounded-full border border-amber-400 bg-amber-100 px-3 py-0.5 text-xs font-extrabold text-amber-950">
                          {t("offlineSavedBadge")}
                        </span>
                      )}
                    </h3>
                    <p className="flex items-center gap-2 text-base font-semibold text-slate-800">
                      <MapPin className="h-5 w-5 text-green-700" aria-hidden="true" />
                      <span>{farm.location}</span>
                    </p>
                    <p>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold ${
                          farm.latitude != null && farm.longitude != null
                            ? "bg-green-100 text-green-900"
                            : "bg-amber-100 text-amber-950"
                        }`}
                      >
                        {farm.latitude != null && farm.longitude != null
                          ? `${t("farmCoordsSaved")} (${farm.latitude}, ${farm.longitude})`
                          : t("farmCoordsMissing")}
                      </span>
                    </p>
                    <p className="flex items-center gap-2 text-base font-semibold text-slate-800">
                      <Ruler className="h-5 w-5 text-green-700" aria-hidden="true" />
                      <span>
                        {farm.area} {unitLabel}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <BigButton
                      variant="secondary"
                      icon={Edit3}
                      onClick={() => openEditForm(farm)}
                    >
                      {t("editFarmButton")}
                    </BigButton>

                    <BigButton
                      variant="subtle"
                      icon={Trash2}
                      onClick={() => setConfirmDeleteId(farm.id)}
                      className="border-red-300 bg-red-50 text-red-900 hover:bg-red-100"
                    >
                      {t("deleteFarmButton")}
                    </BigButton>
                  </div>
                </div>

                {isConfirming && (
                  <div className="mt-5 rounded-2xl border-2 border-red-300 bg-red-50 p-4">
                    <p className="text-lg font-bold text-red-950">
                      {t("confirmDeleteFarmTitle")}
                    </p>
                    <p className="mt-1 text-base text-red-900">
                      {t("confirmDeleteFarmBody")}
                    </p>
                    <div className="mt-4 flex flex-wrap gap-3">
                      <BigButton
                        disabled={deleting}
                        onClick={() => handleConfirmDelete(farm.id)}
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
