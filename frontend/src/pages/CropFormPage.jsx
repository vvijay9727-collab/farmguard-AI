import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Save, Sprout } from "lucide-react";
import { useTranslation } from "../hooks/useTranslation";
import {
  createCrop,
  getMyCrop,
  listMyFarms,
  toDateInputValue,
  updateCrop,
} from "../services/farmService";
import { BigButton } from "../components/BigButton";

export function CropFormPage() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [farms, setFarms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [cropName, setCropName] = useState("");
  const [variety, setVariety] = useState("");
  const [farmId, setFarmId] = useState("");
  const [plantingDate, setPlantingDate] = useState("");
  const [expectedHarvestDate, setExpectedHarvestDate] = useState("");
  const [status, setStatus] = useState("growing");
  const [notes, setNotes] = useState("");
  const [baseVersion, setBaseVersion] = useState(null);

  useEffect(() => {
    let active = true;
    async function loadInitial() {
      setLoading(true);
      setError("");
      try {
        const farmList = await listMyFarms();
        if (active) setFarms(farmList);

        if (isEditing) {
          const crop = await getMyCrop(id);
          if (active && crop) {
            setCropName(crop.cropName || "");
            setVariety(crop.variety || "");
            setFarmId(crop.farmId || "");
            setPlantingDate(toDateInputValue(crop.plantingDate));
            setExpectedHarvestDate(toDateInputValue(crop.expectedHarvestDate));
            setStatus(crop.status || "growing");
            setNotes(crop.notes || "");
            setBaseVersion(crop.version ?? 1);
          }
        }
      } catch (err) {
        if (active) setError(err.message || t("errLoadCrops"));
      } finally {
        if (active) setLoading(false);
      }
    }
    loadInitial();
    return () => {
      active = false;
    };
  }, [id, isEditing, t]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (cropName.trim().length < 2) {
      setError(t("errCropName"));
      return;
    }
    if (!plantingDate) {
      setError(t("errPlantingDate"));
      return;
    }
    if (!expectedHarvestDate) {
      setError(t("errHarvestDate"));
      return;
    }
    if (new Date(expectedHarvestDate) <= new Date(plantingDate)) {
      setError(t("errHarvestAfterPlanting"));
      return;
    }

    setSaving(true);
    try {
      const payload = {
        cropName: cropName.trim(),
        variety: variety.trim(),
        farmId: farmId || null,
        plantingDate,
        expectedHarvestDate,
        status,
        notes: notes.trim(),
        ...(isEditing && baseVersion !== null ? { baseVersion } : {}),
      };

      const saved = isEditing
        ? await updateCrop(id, payload)
        : await createCrop(payload);

      if (saved?._queuedOffline) {
        try {
          window.sessionStorage.setItem("fg_crop_flash", t("offlineFormQueuedMsg"));
        } catch {
          // Ignore storage error
        }
      }

      navigate("/farmer/crops", { replace: true });
    } catch (err) {
      setError(err.message || t("errSaveCrop"));
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "mt-1.5 w-full rounded-2xl border-2 border-green-300 bg-white px-4 py-3 text-base text-slate-900 placeholder:text-slate-500 focus:border-green-700 focus:outline-none";

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <BigButton
        variant="secondary"
        icon={ArrowLeft}
        onClick={() => navigate("/farmer/crops")}
      >
        {t("backButton")}
      </BigButton>

      <section className="rounded-3xl border-2 border-green-300 bg-green-50 p-6 sm:p-8">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-green-700 text-white">
            <Sprout className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-extrabold text-green-950 sm:text-3xl">
            {isEditing ? t("editCropTitle") : t("addCropTitle")}
          </h1>
        </div>

        {loading ? (
          <p className="mt-6 text-lg font-bold text-green-950">
            {t("loadingCrops")}
          </p>
        ) : (
          <>
            {error && (
              <div
                role="alert"
                className="mt-5 rounded-2xl border-2 border-red-400 bg-red-50 px-4 py-3 text-base font-bold text-red-900"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("cropNameLabel")}
                </label>
                <input
                  type="text"
                  value={cropName}
                  onChange={(e) => setCropName(e.target.value)}
                  placeholder={t("cropNamePlaceholder")}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("cropVarietyLabel")}
                </label>
                <input
                  type="text"
                  value={variety}
                  onChange={(e) => setVariety(e.target.value)}
                  placeholder={t("cropVarietyPlaceholder")}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("cropFarmLabel")}
                </label>
                <select
                  value={farmId}
                  onChange={(e) => setFarmId(e.target.value)}
                  className={inputClass}
                >
                  <option value="">{t("cropNoFarmOption")}</option>
                  {farms.map((farm) => (
                    <option key={farm.id} value={farm.id}>
                      {farm.farmName} — {farm.location}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-base font-bold text-green-950">
                    {t("plantingDateLabel")}
                  </label>
                  <input
                    type="date"
                    value={plantingDate}
                    onChange={(e) => setPlantingDate(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="block text-base font-bold text-green-950">
                    {t("expectedHarvestDateLabel")}
                  </label>
                  <input
                    type="date"
                    value={expectedHarvestDate}
                    onChange={(e) => setExpectedHarvestDate(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <span className="block text-base font-bold text-green-950">
                  {t("cropStatusLabel")}
                </span>
                <div className="mt-2 grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setStatus("growing")}
                    className={[
                      "min-h-12 cursor-pointer rounded-2xl border-2 px-4 py-2.5 text-base font-bold transition",
                      status === "growing"
                        ? "border-green-800 bg-green-700 text-white"
                        : "border-green-300 bg-white text-green-950 hover:bg-green-100",
                    ].join(" ")}
                  >
                    {t("statusGrowing")}
                  </button>

                  <button
                    type="button"
                    onClick={() => setStatus("harvested")}
                    className={[
                      "min-h-12 cursor-pointer rounded-2xl border-2 px-4 py-2.5 text-base font-bold transition",
                      status === "harvested"
                        ? "border-green-800 bg-green-700 text-white"
                        : "border-green-300 bg-white text-green-950 hover:bg-green-100",
                    ].join(" ")}
                  >
                    {t("statusHarvested")}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("cropNotesLabel")}
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t("cropNotesPlaceholder")}
                  className={inputClass}
                />
              </div>

              <div className="grid gap-3 pt-2 sm:grid-cols-2">
                <BigButton type="submit" icon={Save} disabled={saving} fullWidth>
                  {saving
                    ? t("pleaseWait")
                    : isEditing
                      ? t("updateCropButton")
                      : t("saveCropButton")}
                </BigButton>

                <BigButton
                  variant="secondary"
                  onClick={() => navigate("/farmer/crops")}
                  fullWidth
                >
                  {t("cancelButton")}
                </BigButton>
              </div>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
