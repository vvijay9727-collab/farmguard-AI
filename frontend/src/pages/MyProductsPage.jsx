import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  ImageOff,
  MapPin,
  Package,
  Plus,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { useTranslation } from "../hooks/useTranslation";
import { formatLocalizedDate } from "../services/farmService";
import {
  deleteProduct,
  getCategoryLabel,
  getUnitLabel,
  listMyProducts,
  updateProductAvailability,
} from "../services/productService";
import { useLowData } from "../context/LowDataContext";
import { BigButton } from "../components/BigButton";
import { OfflineNoticeBar } from "../components/OfflineNoticeBar";
import { SmartImage } from "../components/SmartImage";

const AVAILABILITY_META = {
  available: {
    labelKey: "statusAvailable",
    badgeClass: "border-green-400 bg-green-100 text-green-950",
  },
  unavailable: {
    labelKey: "statusUnavailable",
    badgeClass: "border-slate-300 bg-slate-100 text-slate-800",
  },
  sold_out: {
    labelKey: "statusSoldOut",
    badgeClass: "border-amber-300 bg-amber-100 text-amber-950",
  },
};

export function MyProductsPage() {
  const { t, language } = useTranslation();
  const { lowDataMode } = useLowData();
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [cacheMeta, setCacheMeta] = useState({ fromCache: false, savedAt: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState(() => {
    try {
      const msg = window.sessionStorage.getItem("fg_product_flash") || "";
      window.sessionStorage.removeItem("fg_product_flash");
      return msg;
    } catch {
      return "";
    }
  });
  const [togglingId, setTogglingId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadProducts() {
      setLoading(true);
      setError("");
      try {
        const data = await listMyProducts({ lite: lowDataMode });
        if (active) {
          setProducts(data.products || []);
          setCacheMeta({
            fromCache: Boolean(data._fromCache),
            savedAt: data._savedAt || null,
          });
        }
      } catch (err) {
        if (active) {
          setError(err.message || t("errLoadProducts"));
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    loadProducts();
    function onSynced() {
      loadProducts();
    }
    window.addEventListener("farmguard:sync-completed", onSynced);
    return () => {
      active = false;
      window.removeEventListener("farmguard:sync-completed", onSynced);
    };
  }, [t, lowDataMode]);

  async function handleToggleAvailability(product) {
    const nextAvailability =
      product.availability === "available" ? "unavailable" : "available";

    setTogglingId(product.id);
    setError("");
    setStatusMessage("");
    try {
      const updated = await updateProductAvailability(
        product.id,
        nextAvailability,
        {
          baseVersion: product.version ?? 1,
          displayLabel: product.productName,
        }
      );
      setProducts((prev) =>
        prev.map((item) =>
          item.id === product.id ? { ...item, ...updated } : item
        )
      );
      setStatusMessage(
        updated._queuedOffline
          ? t("offlineFormQueuedMsg")
          : t("availabilityUpdatedMsg")
      );
    } catch (err) {
      setError(err.message || t("errSaveProduct"));
    } finally {
      setTogglingId(null);
    }
  }

  async function handleConfirmDelete(product) {
    setDeleting(true);
    setError("");
    setStatusMessage("");
    try {
      const res = await deleteProduct(product.id, {
        baseVersion: product.version ?? 1,
        displayLabel: product.productName,
      });
      if (res._queuedOffline) {
        setProducts((prev) =>
          prev.map((item) =>
            item.id === product.id
              ? { ...item, _isOfflineDeleting: true, _isOfflinePending: true }
              : item
          )
        );
        setStatusMessage(t("offlineFormQueuedMsg"));
      } else {
        setProducts((prev) => prev.filter((item) => item.id !== product.id));
        setStatusMessage(t("productDeletedMsg"));
      }
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err.message || t("errDeleteProduct"));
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

        <BigButton
          icon={Plus}
          onClick={() => navigate("/farmer/products/new")}
        >
          {t("addProductButton")}
        </BigButton>
      </div>

      <section className="rounded-3xl border-2 border-green-300 bg-green-50 p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-green-700 text-white">
            <ShoppingBag className="h-7 w-7" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-green-950 sm:text-3xl">
              {t("myProductsTitle")}
            </h1>
            <p className="mt-1 text-base text-slate-800">
              {t("myProductsSubtitle")}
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
          <CheckCircle2
            className="h-5 w-5 shrink-0 text-green-700"
            aria-hidden="true"
          />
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
          {t("loadingProducts")}
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-3xl border-2 border-green-200 bg-green-50 p-8 text-center">
          <ShoppingBag
            className="mx-auto h-12 w-12 text-green-700"
            aria-hidden="true"
          />
          <p className="mt-3 text-xl font-extrabold text-green-950">
            {t("emptyProductsTitle")}
          </p>
          <p className="mt-2 text-base text-slate-800">
            {t("emptyProductsHint")}
          </p>
          <div className="mt-5 flex justify-center">
            <BigButton
              icon={Plus}
              onClick={() => navigate("/farmer/products/new")}
            >
              {t("addProductButton")}
            </BigButton>
          </div>
        </div>
      ) : (
        <div className="grid gap-5">
          {products.map((product) => {
            const availMeta =
              AVAILABILITY_META[product.availability] ||
              AVAILABILITY_META.available;
            const unitLabel = getUnitLabel(product.unit, t);
            const categoryLabel = getCategoryLabel(product.category, t);
            const isAvailable = product.availability === "available";
            const isConfirming = confirmDeleteId === product.id;

            return (
              <article
                key={product.id}
                className="rounded-3xl border-2 border-green-300 bg-white p-5 shadow-xs sm:p-6"
              >
                <div className="flex flex-col gap-5 sm:flex-row">
                  {/* Product Photo */}
                  <div className="h-44 w-full shrink-0 overflow-hidden rounded-2xl border border-green-200 bg-green-50 sm:h-44 sm:w-48">
                    <SmartImage
                      imageUrl={product.images?.[0] || product.imageUrl}
                      thumbnailUrl={product.thumbnailUrl || product.images?.[0]}
                      alt={product.productName}
                      preferThumbnail
                    />
                  </div>

                  {/* Product Details */}
                  <div className="flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-2xl font-extrabold text-green-950">
                          {product.productName}
                        </h2>
                        {product.source === "voice_call" && (
                          <span className="rounded-full border border-indigo-300 bg-indigo-50 px-3 py-0.5 text-xs font-extrabold text-indigo-950">
                            {t("sourcePhoneCallBadge")}
                          </span>
                        )}
                        {(!product.images || product.images.length === 0) &&
                          product.source === "voice_call" && (
                            <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-0.5 text-xs font-extrabold text-amber-950">
                              {t("addPhotoHintBadge")}
                            </span>
                          )}
                        {product._isOfflinePending && (
                          <span className="rounded-full border border-amber-400 bg-amber-100 px-3 py-0.5 text-xs font-extrabold text-amber-950">
                            {t("offlineSavedBadge")}
                          </span>
                        )}
                      </div>
                      <span
                        className={`rounded-full border px-3.5 py-1 text-sm font-bold ${availMeta.badgeClass}`}
                      >
                        {t(availMeta.labelKey)}
                      </span>
                    </div>

                    <p className="text-base font-semibold text-slate-700">
                      {categoryLabel}
                      {product.variety ? ` • ${product.variety}` : ""}
                      {product.quality ? ` • ${product.quality}` : ""}
                    </p>
                    {product.agmarkNumber && (
                      <p className="text-xs font-bold text-slate-700">
                        {t("agmarkNumberLabel")}: {product.agmarkNumber} (
                        {t("agmarkNotVerifiedLabel")})
                      </p>
                    )}

                    <div className="flex flex-wrap gap-3 pt-1">
                      <span className="inline-flex items-center gap-1.5 rounded-2xl border border-green-300 bg-green-50 px-4 py-2 text-lg font-extrabold text-green-950">
                        {t("rupeePerUnitPrefix")}
                        {product.pricePerUnit} {t("perUnitWord")} {unitLabel}
                      </span>

                      <span className="inline-flex items-center gap-2 rounded-2xl border border-green-200 bg-white px-4 py-2 text-lg font-bold text-slate-900">
                        <Package
                          className="h-5 w-5 text-green-700"
                          aria-hidden="true"
                        />
                        {product.quantity} {unitLabel}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-4 pt-1 text-base text-slate-800">
                      <span className="flex items-center gap-1.5 font-medium">
                        <MapPin
                          className="h-5 w-5 text-green-700"
                          aria-hidden="true"
                        />
                        {product.location}
                      </span>

                      <span className="flex items-center gap-1.5 font-medium">
                        <Calendar
                          className="h-5 w-5 text-green-700"
                          aria-hidden="true"
                        />
                        {t("productHarvestDateLabel")}:{" "}
                        {formatLocalizedDate(product.harvestDate, language)}
                      </span>
                    </div>

                    {product.description && (
                      <p className="text-base text-slate-700">
                        {product.description}
                      </p>
                    )}
                  </div>
                </div>

                {/* Large Action Buttons */}
                <div className="mt-5 flex flex-wrap gap-3 border-t border-green-100 pt-4">
                  <BigButton
                    variant="secondary"
                    icon={Edit3}
                    onClick={() => navigate(`/farmer/products/${product.id}/edit`)}
                  >
                    {t("editProductButton")}
                  </BigButton>

                  <BigButton
                    variant="subtle"
                    icon={isAvailable ? EyeOff : Eye}
                    disabled={togglingId === product.id}
                    onClick={() => handleToggleAvailability(product)}
                  >
                    {togglingId === product.id
                      ? t("pleaseWait")
                      : isAvailable
                        ? t("markUnavailableButton")
                        : t("markAvailableButton")}
                  </BigButton>

                  <BigButton
                    variant="subtle"
                    icon={Trash2}
                    onClick={() => setConfirmDeleteId(product.id)}
                    className="border-red-300 bg-red-50 text-red-900 hover:bg-red-100"
                  >
                    {t("deleteProductButton")}
                  </BigButton>
                </div>

                {isConfirming && (
                  <div className="mt-4 rounded-2xl border-2 border-red-300 bg-red-50 p-4">
                    <p className="text-lg font-bold text-red-950">
                      {t("confirmDeleteProductTitle")}
                    </p>
                    <p className="mt-1 text-base text-red-900">
                      {t("confirmDeleteProductBody")}
                    </p>
                    <div className="mt-4 flex flex-wrap gap-3">
                      <BigButton
                        disabled={deleting}
                        onClick={() => handleConfirmDelete(product)}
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
