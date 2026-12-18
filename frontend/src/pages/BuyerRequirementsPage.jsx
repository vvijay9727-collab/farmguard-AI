import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ClipboardPlus,
  Edit3,
  Eye,
  MapPin,
  Plus,
  XCircle,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useLowData } from "../context/LowDataContext";
import { useTranslation } from "../hooks/useTranslation";
import {
  CATEGORY_OPTIONS,
  UNIT_OPTIONS,
  getCategoryLabel,
  getUnitLabel,
} from "../services/productService";
import {
  REQUIREMENT_STATUS_META,
  closeMyBuyerRequirement,
  createBuyerRequirement,
  listMyBuyerRequirements,
  updateMyBuyerRequirement,
} from "../services/requirementService";
import { BigButton } from "../components/BigButton";

function toDateInput(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

function defaultExpiryInput() {
  const d = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

export function BuyerRequirementsPage() {
  const { user } = useAuth();
  const { lowDataMode } = useLowData();
  const { t, language } = useTranslation();
  const navigate = useNavigate();

  const [requirements, setRequirements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmCloseId, setConfirmCloseId] = useState(null);

  // Form fields
  const [productName, setProductName] = useState("");
  const [category, setCategory] = useState("grains");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("quintal");
  const [maxPricePerUnit, setMaxPricePerUnit] = useState("");
  const [qualityNote, setQualityNote] = useState("");
  const [neededBy, setNeededBy] = useState("");
  const [expiresAt, setExpiresAt] = useState(() => defaultExpiryInput());
  const [location, setLocation] = useState(() => user?.location || "");
  const [notes, setNotes] = useState("");

  async function loadRequirements() {
    setLoading(true);
    setError("");
    try {
      const data = await listMyBuyerRequirements({
        limit: lowDataMode ? 6 : 12,
        lite: lowDataMode,
      });
      setRequirements(data.requirements || []);
    } catch (err) {
      setError(err.message || t("wantedErrLoad"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRequirements();
  }, [lowDataMode]); // eslint-disable-line react-hooks/exhaustive-deps

  function resetForm() {
    setEditingId(null);
    setProductName("");
    setCategory("grains");
    setQuantity("");
    setUnit("quintal");
    setMaxPricePerUnit("");
    setQualityNote("");
    setNeededBy("");
    setExpiresAt(defaultExpiryInput());
    setLocation(user?.location || "");
    setNotes("");
  }

  function startEdit(item) {
    setEditingId(item.id);
    setProductName(item.productName || "");
    setCategory(item.category || "grains");
    setQuantity(String(item.quantity || ""));
    setUnit(item.unit || "quintal");
    setMaxPricePerUnit(
      item.maxPricePerUnit !== null && item.maxPricePerUnit !== undefined
        ? String(item.maxPricePerUnit)
        : ""
    );
    setQualityNote(item.qualityNote || "");
    setNeededBy(toDateInput(item.neededBy));
    setExpiresAt(toDateInput(item.expiresAt) || defaultExpiryInput());
    setLocation(item.location || "");
    setNotes(item.notes || "");
    setShowForm(true);
    setError("");
    setStatusMessage("");
  }

  async function handleSave(e) {
    e.preventDefault();
    setError("");
    setStatusMessage("");

    if (!productName.trim() || Number(quantity) <= 0 || !location.trim()) {
      setError(t("wantedErrValidation"));
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        productName: productName.trim(),
        category,
        quantity: Number(quantity),
        unit,
        maxPricePerUnit: maxPricePerUnit ? Number(maxPricePerUnit) : null,
        qualityNote: qualityNote.trim(),
        neededBy: neededBy || null,
        expiresAt: expiresAt ? `${expiresAt}T23:59:59.000Z` : undefined,
        location: location.trim(),
        notes: notes.trim(),
      };

      if (editingId) {
        await updateMyBuyerRequirement(editingId, payload);
        setStatusMessage(t("wantedUpdatedMsg"));
      } else {
        await createBuyerRequirement(payload);
        setStatusMessage(t("wantedCreatedMsg"));
      }
      resetForm();
      setShowForm(false);
      await loadRequirements();
    } catch (err) {
      setError(err.message || t("wantedErrSave"));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCloseRequirement(id) {
    setError("");
    setStatusMessage("");
    try {
      await closeMyBuyerRequirement(id);
      setConfirmCloseId(null);
      setStatusMessage(t("wantedClosedMsg"));
      await loadRequirements();
    } catch (err) {
      setError(err.message || t("wantedErrClose"));
    }
  }

  function formatDate(d) {
    if (!d) return "—";
    const parsed = new Date(d);
    if (Number.isNaN(parsed.getTime())) return "—";
    const locale = language === "te" ? "te-IN" : language === "hi" ? "hi-IN" : "en-IN";
    return parsed.toLocaleDateString(locale, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }

  const inputClass =
    "mt-1.5 min-h-12 w-full rounded-2xl border-2 border-green-300 bg-white px-4 py-2.5 text-base font-medium text-slate-900 focus:border-green-700 focus:outline-none";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BigButton
          variant="secondary"
          icon={ArrowLeft}
          onClick={() => navigate("/buyer/dashboard")}
        >
          {t("backToDashboard")}
        </BigButton>

        <BigButton
          icon={Plus}
          onClick={() => {
            if (showForm && !editingId) {
              setShowForm(false);
            } else {
              resetForm();
              setShowForm(true);
            }
          }}
        >
          {t("wantedPostButton")}
        </BigButton>
      </div>

      <section className="rounded-3xl border-2 border-green-300 bg-green-50 p-6">
        <div className="flex items-start gap-3">
          <ClipboardPlus className="mt-1 h-8 w-8 text-green-800" aria-hidden="true" />
          <div>
            <h1 className="text-2xl font-extrabold text-green-950 sm:text-3xl">
              {t("wantedBuyerPageTitle")}
            </h1>
            <p className="mt-1 text-base font-medium text-slate-800">
              {t("wantedBuyerPageSubtitle")}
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

      {statusMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border-2 border-green-400 bg-green-50 px-4 py-3 text-base font-bold text-green-950"
        >
          <CheckCircle2 className="h-5 w-5 text-green-700" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      {showForm && (
        <section className="rounded-3xl border-2 border-green-300 bg-white p-6">
          <h2 className="text-xl font-extrabold text-green-950">
            {editingId ? t("wantedEditTitle") : t("wantedPostButton")}
          </h2>

          <form onSubmit={handleSave} className="mt-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("wantedCropLabel")}
                </label>
                <input
                  type="text"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder={t("wantedCropPlaceholder")}
                  className={inputClass}
                  required
                />
              </div>

              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("productCategoryLabel")}
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className={inputClass}
                >
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {t(c.labelKey)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("requestedQuantityLabel")}
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className={inputClass}
                  required
                />
              </div>

              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("productUnitLabel")}
                </label>
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className={inputClass}
                >
                  {UNIT_OPTIONS.map((u) => (
                    <option key={u.value} value={u.value}>
                      {t(u.labelKey)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("wantedMaxPriceLabel")}
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  value={maxPricePerUnit}
                  onChange={(e) => setMaxPricePerUnit(e.target.value)}
                  placeholder={t("wantedOptionalLabel")}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("locationLabel")}
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className={inputClass}
                  required
                />
              </div>

              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("wantedNeededByLabel")}
                </label>
                <input
                  type="date"
                  value={neededBy}
                  onChange={(e) => setNeededBy(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("wantedExpiresAtLabel")}
                </label>
                <input
                  type="date"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("wantedQualityLabel")}
                </label>
                <input
                  type="text"
                  value={qualityNote}
                  onChange={(e) => setQualityNote(e.target.value)}
                  placeholder={t("wantedOptionalLabel")}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("cropNotesLabel")}
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t("wantedOptionalLabel")}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <BigButton type="submit" disabled={submitting}>
                {submitting ? t("pleaseWait") : t("wantedSaveButton")}
              </BigButton>
              <BigButton
                variant="secondary"
                type="button"
                onClick={() => {
                  setShowForm(false);
                  resetForm();
                }}
              >
                {t("cancelButton")}
              </BigButton>
            </div>
          </form>
        </section>
      )}

      {loading ? (
        <div className="rounded-3xl border-2 border-green-200 bg-white p-8 text-center text-lg font-bold text-green-900">
          {t("loadingRequests")}
        </div>
      ) : requirements.length === 0 ? (
        <div className="rounded-3xl border-2 border-green-200 bg-white p-8 text-center">
          <p className="text-xl font-extrabold text-green-950">
            {t("wantedBuyerEmptyTitle")}
          </p>
          <p className="mt-2 text-base font-medium text-slate-700">
            {t("wantedBuyerEmptyDesc")}
          </p>
        </div>
      ) : (
        <div className="grid gap-4">
          {requirements.map((item) => {
            const meta =
              REQUIREMENT_STATUS_META[item.status] || REQUIREMENT_STATUS_META.open;
            const unitText = getUnitLabel(item.unit, t);
            return (
              <article
                key={item.id}
                className="space-y-4 rounded-3xl border-2 border-green-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex rounded-full border px-3 py-1 text-xs font-extrabold ${meta.badgeClass}`}
                      >
                        {t(meta.labelKey)}
                      </span>
                      <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-bold text-green-950">
                        {getCategoryLabel(item.category, t)}
                      </span>
                    </div>
                    <h2 className="mt-2 text-2xl font-extrabold text-green-950">
                      {item.productName}
                    </h2>
                  </div>

                  <div className="rounded-2xl border border-green-200 bg-green-50 px-4 py-2 text-right">
                    <span className="block text-xs font-bold text-slate-600">
                      {t("wantedRemainingLabel")}
                    </span>
                    <span className="text-lg font-extrabold text-green-950">
                      {item.remainingQuantity ?? item.quantity} / {item.quantity}{" "}
                      {unitText}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 text-sm font-bold text-slate-700">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 text-green-700" aria-hidden="true" />
                    {item.location}
                  </span>
                  {item.maxPricePerUnit ? (
                    <span>
                      {t("wantedMaxPriceLabel")}: ₹{item.maxPricePerUnit}/{unitText}
                    </span>
                  ) : null}
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-4 w-4 text-green-700" aria-hidden="true" />
                    {t("wantedExpiresAtLabel")}: {formatDate(item.expiresAt)}
                  </span>
                </div>

                <div className="flex flex-wrap gap-3 border-t border-green-100 pt-3">
                  <BigButton
                    icon={Eye}
                    onClick={() => navigate(`/buyer/requirements/${item.id}`)}
                  >
                    {t("wantedViewResponsesBtn")} ({item.responseCount ?? 0})
                  </BigButton>

                  {item.status === "open" && (
                    <>
                      <BigButton
                        variant="secondary"
                        icon={Edit3}
                        onClick={() => startEdit(item)}
                      >
                        {t("editProductButton")}
                      </BigButton>
                      <BigButton
                        variant="subtle"
                        icon={XCircle}
                        onClick={() => setConfirmCloseId(item.id)}
                      >
                        {t("wantedCloseBtn")}
                      </BigButton>
                    </>
                  )}
                </div>

                {confirmCloseId === item.id && (
                  <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4">
                    <p className="text-base font-extrabold text-amber-950">
                      {t("wantedConfirmCloseMsg")}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-3">
                      <BigButton onClick={() => handleCloseRequirement(item.id)}>
                        {t("wantedCloseBtn")}
                      </BigButton>
                      <BigButton
                        variant="secondary"
                        onClick={() => setConfirmCloseId(null)}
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
