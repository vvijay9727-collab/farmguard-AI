import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Inbox,
  MapPin,
  Search,
  Send,
  Sparkles,
  Undo2,
} from "lucide-react";
import { useLowData } from "../context/LowDataContext";
import { useTranslation } from "../hooks/useTranslation";
import {
  CATEGORY_OPTIONS,
  getCategoryLabel,
  getUnitLabel,
  listMyProducts,
} from "../services/productService";
import {
  RESPONSE_STATUS_META,
  listMyRequirementResponses,
  listOpenBuyerRequirements,
  respondToRequirement,
  withdrawMyRequirementResponse,
} from "../services/requirementService";
import { BigButton } from "../components/BigButton";

export function FarmerWantedPage() {
  const { lowDataMode } = useLowData();
  const { t, language } = useTranslation();
  const navigate = useNavigate();

  const [tab, setTab] = useState("open"); // "open" | "mine"
  const [requirements, setRequirements] = useState([]);
  const [myResponses, setMyResponses] = useState([]);
  const [myProducts, setMyProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  // Filters
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [location, setLocation] = useState("");
  const [minQuantity, setMinQuantity] = useState("");

  // Inline respond form state per selected requirement
  const [activeReqId, setActiveReqId] = useState(null);
  const [selectedProductId, setSelectedProductId] = useState("");
  const [quantityOffered, setQuantityOffered] = useState("");
  const [pricePerUnit, setPricePerUnit] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function loadData(overrideFilters = {}) {
    setLoading(true);
    setError("");
    try {
      const f = {
        search: overrideFilters.search ?? search,
        category: overrideFilters.category ?? category,
        location: overrideFilters.location ?? location,
        minQuantity: overrideFilters.minQuantity ?? minQuantity,
        limit: lowDataMode ? 6 : 12,
        lite: lowDataMode,
      };
      const [openData, respData, prodData] = await Promise.all([
        listOpenBuyerRequirements(f),
        listMyRequirementResponses(),
        listMyProducts({ lite: true }),
      ]);
      setRequirements(openData.requirements || []);
      setMyResponses(respData.responses || []);
      setMyProducts(
        (prodData.products || []).filter(
          (p) => p.availability === "available" && Number(p.quantity) > 0
        )
      );
    } catch (err) {
      setError(err.message || t("wantedErrLoad"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [lowDataMode]); // eslint-disable-line react-hooks/exhaustive-deps

  function openRespondForm(reqItem) {
    setError("");
    setStatusMessage("");
    const unitProducts = myProducts.filter((p) => p.unit === reqItem.unit);
    const preferred =
      unitProducts.find((p) =>
        (reqItem.matchingProductIds || []).includes(p.id)
      ) || unitProducts[0];

    setActiveReqId(reqItem.id);
    if (preferred) {
      setSelectedProductId(preferred.id);
      const maxAllowed = Math.min(
        Number(reqItem.remainingQuantity ?? reqItem.quantity),
        Number(preferred.quantity)
      );
      setQuantityOffered(String(maxAllowed));
      setPricePerUnit(String(preferred.pricePerUnit));
    } else {
      setSelectedProductId("");
      setQuantityOffered("");
      setPricePerUnit("");
    }
    setMessage("");
  }

  function handleSelectProduct(productId, reqItem) {
    setSelectedProductId(productId);
    const prod = myProducts.find((p) => p.id === productId);
    if (prod) {
      const maxAllowed = Math.min(
        Number(reqItem.remainingQuantity ?? reqItem.quantity),
        Number(prod.quantity)
      );
      setQuantityOffered(String(maxAllowed));
      setPricePerUnit(String(prod.pricePerUnit));
    }
  }

  async function handleSubmitResponse(e, reqItem) {
    e.preventDefault();
    setError("");
    setStatusMessage("");

    if (!selectedProductId) {
      setError(t("wantedErrSelectProduct"));
      return;
    }

    setSubmitting(true);
    try {
      await respondToRequirement(reqItem.id, {
        productId: selectedProductId,
        quantityOffered: Number(quantityOffered),
        pricePerUnit: pricePerUnit ? Number(pricePerUnit) : undefined,
        message: message.trim(),
      });
      setActiveReqId(null);
      setStatusMessage(t("wantedResponseSentMsg"));
      await loadData();
    } catch (err) {
      setError(err.message || t("wantedErrRespond"));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleWithdraw(responseId) {
    setError("");
    setStatusMessage("");
    try {
      await withdrawMyRequirementResponse(responseId);
      setStatusMessage(t("wantedWithdrawnMsg"));
      await loadData();
    } catch (err) {
      setError(err.message || t("wantedErrWithdraw"));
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
          onClick={() => navigate("/farmer/dashboard")}
        >
          {t("backToDashboard")}
        </BigButton>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab("open")}
            className={`min-h-12 cursor-pointer rounded-2xl border-2 px-4 py-2 text-base font-extrabold transition ${
              tab === "open"
                ? "border-green-800 bg-green-800 text-white"
                : "border-green-300 bg-white text-green-950"
            }`}
          >
            {t("wantedTabOpen")} ({requirements.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("mine")}
            className={`min-h-12 cursor-pointer rounded-2xl border-2 px-4 py-2 text-base font-extrabold transition ${
              tab === "mine"
                ? "border-green-800 bg-green-800 text-white"
                : "border-green-300 bg-white text-green-950"
            }`}
          >
            {t("wantedTabMyResponses")} ({myResponses.length})
          </button>
        </div>
      </div>

      <section className="rounded-3xl border-2 border-green-300 bg-green-50 p-6">
        <div className="flex items-start gap-3">
          <Inbox className="mt-1 h-8 w-8 text-green-800" aria-hidden="true" />
          <div>
            <h1 className="text-2xl font-extrabold text-green-950 sm:text-3xl">
              {t("wantedFarmerPageTitle")}
            </h1>
            <p className="mt-1 text-base font-medium text-slate-800">
              {t("wantedFarmerPageSubtitle")}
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

      {tab === "open" && (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadData();
            }}
            className="grid gap-3 rounded-3xl border-2 border-green-200 bg-white p-5 sm:grid-cols-4"
          >
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("wantedSearchPlaceholder")}
              className={inputClass}
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={inputClass}
            >
              <option value="">{t("allCategoriesOption")}</option>
              {CATEGORY_OPTIONS.map((c) => (
                <option key={c.value} value={c.value}>
                  {t(c.labelKey)}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder={t("locationLabel")}
              className={inputClass}
            />
            <div className="flex items-end gap-2">
              <input
                type="number"
                min="0"
                step="any"
                value={minQuantity}
                onChange={(e) => setMinQuantity(e.target.value)}
                placeholder={t("minQuantityPlaceholder")}
                className={inputClass}
              />
              <BigButton type="submit" icon={Search}>
                {t("applyFiltersButton")}
              </BigButton>
            </div>
          </form>

          {loading ? (
            <div className="rounded-3xl border-2 border-green-200 bg-white p-8 text-center text-lg font-bold text-green-900">
              {t("loadingRequests")}
            </div>
          ) : requirements.length === 0 ? (
            <div className="rounded-3xl border-2 border-green-200 bg-white p-8 text-center text-base font-bold text-slate-700">
              {t("wantedFarmerEmptyDesc")}
            </div>
          ) : (
            <div className="grid gap-4">
              {requirements.map((item) => {
                const unitText = getUnitLabel(item.unit, t);
                const matchingUnitProducts = myProducts.filter(
                  (p) => p.unit === item.unit
                );
                const hasMyResponse = Boolean(item.myResponse);
                const myRespMeta = hasMyResponse
                  ? RESPONSE_STATUS_META[item.myResponse.status]
                  : null;

                return (
                  <article
                    key={item.id}
                    className="space-y-4 rounded-3xl border-2 border-green-200 bg-white p-5 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-extrabold text-green-950">
                            {getCategoryLabel(item.category, t)}
                          </span>
                          {item.matchesMyProducts && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-3 py-1 text-xs font-extrabold text-white">
                              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                              {t("wantedMatchesProductBadge")}
                            </span>
                          )}
                          {myRespMeta && (
                            <span
                              className={`inline-flex rounded-full border px-3 py-1 text-xs font-extrabold ${myRespMeta.badgeClass}`}
                            >
                              {t(myRespMeta.labelKey)}
                            </span>
                          )}
                        </div>
                        <h2 className="mt-2 text-2xl font-extrabold text-green-950">
                          {item.productName}
                        </h2>
                        <p className="mt-1 text-sm font-bold text-slate-700">
                          {t("buyerLabel")}: {item.buyer?.name}
                        </p>
                      </div>

                      <div className="rounded-2xl border border-green-200 bg-green-50 px-4 py-2 text-right">
                        <span className="block text-xs font-bold text-slate-600">
                          {t("wantedRemainingLabel")}
                        </span>
                        <span className="text-xl font-extrabold text-green-950">
                          {item.remainingQuantity ?? item.quantity} {unitText}
                        </span>
                        {item.maxPricePerUnit ? (
                          <span className="block text-xs font-bold text-green-800">
                            {t("wantedMaxPriceLabel")}: ₹{item.maxPricePerUnit}/
                            {unitText}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-4 text-sm font-bold text-slate-700">
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-4 w-4 text-green-700" aria-hidden="true" />
                        {item.location}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-4 w-4 text-green-700" aria-hidden="true" />
                        {t("wantedExpiresAtLabel")}: {formatDate(item.expiresAt)}
                      </span>
                    </div>

                    {activeReqId === item.id ? (
                      <form
                        onSubmit={(e) => handleSubmitResponse(e, item)}
                        className="space-y-4 rounded-2xl border-2 border-green-300 bg-green-50/70 p-4"
                      >
                        <h3 className="text-lg font-extrabold text-green-950">
                          {t("wantedRespondFormTitle")}
                        </h3>

                        {matchingUnitProducts.length === 0 ? (
                          <p className="text-sm font-bold text-amber-950">
                            {t("wantedNoMatchingUnitProduct").replace(
                              "{unit}",
                              unitText
                            )}
                          </p>
                        ) : (
                          <>
                            <div className="grid gap-3 sm:grid-cols-3">
                              <div>
                                <label className="block text-sm font-bold text-green-950">
                                  {t("wantedSelectProductLabel")}
                                </label>
                                <select
                                  value={selectedProductId}
                                  onChange={(e) =>
                                    handleSelectProduct(e.target.value, item)
                                  }
                                  className={inputClass}
                                  required
                                >
                                  {matchingUnitProducts.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.productName} ({p.quantity} {unitText} • ₹
                                      {p.pricePerUnit})
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label className="block text-sm font-bold text-green-950">
                                  {t("wantedOfferedQtyLabel")}
                                </label>
                                <input
                                  type="number"
                                  min="0.01"
                                  step="any"
                                  value={quantityOffered}
                                  onChange={(e) => setQuantityOffered(e.target.value)}
                                  className={inputClass}
                                  required
                                />
                              </div>

                              <div>
                                <label className="block text-sm font-bold text-green-950">
                                  {t("productPriceLabel")}
                                </label>
                                <input
                                  type="number"
                                  min="0.01"
                                  step="any"
                                  value={pricePerUnit}
                                  onChange={(e) => setPricePerUnit(e.target.value)}
                                  className={inputClass}
                                  required
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-sm font-bold text-green-950">
                                {t("cropNotesLabel")}
                              </label>
                              <input
                                type="text"
                                value={message}
                                onChange={(e) => setMessage(e.target.value)}
                                className={inputClass}
                              />
                            </div>

                            <div className="flex flex-wrap gap-3">
                              <BigButton
                                type="submit"
                                icon={Send}
                                disabled={submitting}
                              >
                                {submitting
                                  ? t("pleaseWait")
                                  : t("wantedSubmitOfferBtn")}
                              </BigButton>
                              <BigButton
                                variant="secondary"
                                type="button"
                                onClick={() => setActiveReqId(null)}
                              >
                                {t("cancelButton")}
                              </BigButton>
                            </div>
                          </>
                        )}
                      </form>
                    ) : (
                      <div className="flex flex-wrap gap-3 border-t border-green-100 pt-3">
                        {!hasMyResponse ||
                        item.myResponse.status === "withdrawn" ||
                        item.myResponse.status === "buyer_rejected" ? (
                          <BigButton
                            icon={Send}
                            onClick={() => openRespondForm(item)}
                          >
                            {t("wantedRespondBtn")}
                          </BigButton>
                        ) : item.myResponse?.orderId ? (
                          <BigButton
                            icon={ClipboardList}
                            onClick={() =>
                              navigate(`/farmer/orders/${item.myResponse.orderId}`)
                            }
                          >
                            {t("wantedViewOrderBtn")}
                          </BigButton>
                        ) : null}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {tab === "mine" && (
        <div className="grid gap-4">
          {myResponses.length === 0 ? (
            <div className="rounded-3xl border-2 border-green-200 bg-white p-8 text-center text-base font-bold text-slate-700">
              {t("wantedMyResponsesEmpty")}
            </div>
          ) : (
            myResponses.map((resp) => {
              const meta =
                RESPONSE_STATUS_META[resp.status] ||
                RESPONSE_STATUS_META.farmer_responded;
              const unitText = getUnitLabel(
                resp.product?.unit || resp.requirement?.unit || "kg",
                t
              );
              return (
                <article
                  key={resp.id}
                  className="space-y-3 rounded-3xl border-2 border-green-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex rounded-full border px-3 py-1 text-xs font-extrabold ${meta.badgeClass}`}
                      >
                        {t(meta.labelKey)}
                      </span>
                      {resp.source === "voice_call" && (
                        <span className="rounded-full border border-indigo-300 bg-indigo-50 px-2.5 py-0.5 text-xs font-extrabold text-indigo-950">
                          {t("sourcePhoneCallBadge")}
                        </span>
                      )}
                    </div>
                    <span className="text-lg font-extrabold text-green-950">
                      ₹{resp.pricePerUnit}/{unitText} • {resp.quantityOffered}{" "}
                      {unitText}
                    </span>
                  </div>

                  <h2 className="text-xl font-extrabold text-green-950">
                    {resp.requirement?.productName || resp.product?.productName}
                  </h2>

                  <p className="text-sm font-bold text-slate-700">
                    {t("wantedUsingProductLabel")}: {resp.product?.productName}
                  </p>

                  <div className="flex flex-wrap gap-3 pt-2">
                    {resp.status === "farmer_responded" && (
                      <BigButton
                        variant="subtle"
                        icon={Undo2}
                        onClick={() => handleWithdraw(resp.id)}
                      >
                        {t("wantedWithdrawBtn")}
                      </BigButton>
                    )}

                    {resp.orderId && (
                      <BigButton
                        icon={ClipboardList}
                        onClick={() => navigate(`/farmer/orders/${resp.orderId}`)}
                      >
                        {t("wantedViewOrderBtn")}
                      </BigButton>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
