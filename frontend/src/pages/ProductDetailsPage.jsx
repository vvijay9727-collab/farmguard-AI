import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Handshake,
  ImageOff,
  Lock,
  MapPin,
  Package,
  Send,
  ShoppingBag,
  User,
} from "lucide-react";
import { useTranslation } from "../hooks/useTranslation";
import { formatLocalizedDate } from "../services/farmService";
import { getCategoryLabel, getUnitLabel } from "../services/productService";
import { fetchMarketplaceProductById } from "../services/marketplaceService";
import { createPurchaseRequest } from "../services/transactionService";
import { apiUrl } from "../services/api";
import { BigButton } from "../components/BigButton";
import { SmartImage } from "../components/SmartImage";

export function ProductDetailsPage() {
  const { id } = useParams();
  const { t, language } = useTranslation();
  const navigate = useNavigate();

  const [product, setProduct] = useState(null);
  const [selectedImage, setSelectedImage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Purchase request form state
  const [quantity, setQuantity] = useState("");
  const [proposedPrice, setProposedPrice] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [requestError, setRequestError] = useState("");
  const [createdRequest, setCreatedRequest] = useState(null);

  useEffect(() => {
    let active = true;
    async function loadProduct() {
      setLoading(true);
      setError("");
      try {
        const item = await fetchMarketplaceProductById(id);
        if (active && item) {
          setProduct(item);
          setSelectedImage(0);
          setProposedPrice(String(item.pricePerUnit ?? ""));
          setQuantity("1");
        }
      } catch (err) {
        if (active) setError(err.message || t("errLoadProductDetails"));
      } finally {
        if (active) setLoading(false);
      }
    }
    loadProduct();
    return () => {
      active = false;
    };
  }, [id, t]);

  async function handleSendRequest(event) {
    event.preventDefault();
    setRequestError("");

    const numQty = Number(quantity);
    if (!Number.isFinite(numQty) || numQty <= 0) {
      setRequestError(t("errProductQuantity"));
      return;
    }

    const numPrice = Number(proposedPrice);
    if (!Number.isFinite(numPrice) || numPrice <= 0) {
      setRequestError(t("errProductPrice"));
      return;
    }

    setSubmitting(true);
    try {
      const reqDoc = await createPurchaseRequest({
        productId: product.id,
        quantity: numQty,
        proposedPrice: numPrice,
        message: message.trim(),
      });
      setCreatedRequest(reqDoc);
    } catch (err) {
      setRequestError(
        err?.needsInternet ? t("offlineNeedsInternet") : err.message || t("errSendRequest")
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <BigButton
          variant="secondary"
          icon={ArrowLeft}
          onClick={() => navigate("/buyer/marketplace")}
        >
          {t("backToMarketplace")}
        </BigButton>
        <div className="rounded-3xl border-2 border-green-200 bg-green-50 p-8 text-center text-lg font-bold text-green-950">
          {t("loadingProductDetails")}
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="space-y-6">
        <BigButton
          variant="secondary"
          icon={ArrowLeft}
          onClick={() => navigate("/buyer/marketplace")}
        >
          {t("backToMarketplace")}
        </BigButton>
        <div
          role="alert"
          className="rounded-3xl border-2 border-red-400 bg-red-50 p-6 text-center text-lg font-bold text-red-900"
        >
          {error || t("errLoadProductDetails")}
        </div>
      </div>
    );
  }

  const unitLabel = getUnitLabel(product.unit, t);
  const categoryLabel = getCategoryLabel(product.category, t);
  const images = product.images || [];
  const mainPhoto = images[selectedImage] || images[0] || null;
  const numQty = Number(quantity);
  const numPrice = Number(proposedPrice);
  const estimatedTotal =
    Number.isFinite(numQty) &&
    numQty > 0 &&
    Number.isFinite(numPrice) &&
    numPrice > 0
      ? Math.round(numQty * numPrice * 100) / 100
      : 0;

  const inputClass =
    "mt-1.5 w-full rounded-2xl border-2 border-green-300 bg-white px-4 py-3 text-base text-slate-900 placeholder:text-slate-500 focus:border-green-700 focus:outline-none";

  return (
    <div className="space-y-6">
      <BigButton
        variant="secondary"
        icon={ArrowLeft}
        onClick={() => navigate("/buyer/marketplace")}
      >
        {t("backToMarketplace")}
      </BigButton>

      <section className="rounded-3xl border-2 border-green-300 bg-white p-5 shadow-xs sm:p-8">
        <div className="grid gap-6 md:grid-cols-2">
          {/* Image Gallery */}
          <div className="space-y-3">
            <div className="h-72 w-full overflow-hidden rounded-2xl border-2 border-green-200 bg-green-50">
              <SmartImage
                imageUrl={mainPhoto}
                thumbnailUrl={mainPhoto}
                alt={product.productName}
              />
            </div>

            {images.length > 1 && (
              <div className="flex flex-wrap gap-2">
                {images.map((img, idx) => (
                  <button
                    key={img}
                    type="button"
                    onClick={() => setSelectedImage(idx)}
                    className={[
                      "h-16 w-16 cursor-pointer overflow-hidden rounded-xl border-2",
                      selectedImage === idx
                        ? "border-green-700"
                        : "border-green-200",
                    ].join(" ")}
                  >
                    <img
                      src={apiUrl(img)}
                      alt={`${product.productName} ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Product Details */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="rounded-full border border-green-400 bg-green-100 px-3.5 py-1 text-sm font-bold text-green-950">
                {t("statusAvailable")}
              </span>
              {product.source === "voice_call" && (
                <span className="rounded-full border border-indigo-300 bg-indigo-50 px-3 py-1 text-xs font-extrabold text-indigo-950">
                  {t("sourcePhoneCallBadge")}
                </span>
              )}
              <span className="text-sm font-bold text-slate-700">
                {categoryLabel}
              </span>
            </div>

            <h1 className="text-3xl font-extrabold text-green-950">
              {product.productName}
            </h1>

            {(product.variety || product.quality) && (
              <p className="text-base font-semibold text-slate-800">
                {product.variety}
                {product.variety && product.quality ? " • " : ""}
                {product.quality}
              </p>
            )}
            {product.agmarkNumber && (
              <p className="text-sm font-bold text-slate-700">
                {t("agmarkNumberLabel")}: {product.agmarkNumber} (
                {t("agmarkNotVerifiedLabel")})
              </p>
            )}

            <div className="rounded-2xl border-2 border-green-300 bg-green-50 p-4">
              <p className="text-3xl font-extrabold text-green-950">
                {t("rupeePerUnitPrefix")}
                {product.pricePerUnit} {t("perUnitWord")} {unitLabel}
              </p>
              <p className="mt-1 flex items-center gap-2 text-lg font-bold text-slate-800">
                <Package className="h-5 w-5 text-green-700" aria-hidden="true" />
                <span>
                  {t("productQuantityLabel")}: {product.quantity} {unitLabel}
                </span>
              </p>
            </div>

            <div className="space-y-2 text-base font-medium text-slate-800">
              <p className="flex items-center gap-2">
                <MapPin className="h-5 w-5 text-green-700" aria-hidden="true" />
                <span>
                  {t("productLocationLabel")}: {product.location}
                </span>
              </p>
              <p className="flex items-center gap-2">
                <Calendar className="h-5 w-5 text-green-700" aria-hidden="true" />
                <span>
                  {t("productHarvestDateLabel")}:{" "}
                  {formatLocalizedDate(product.harvestDate, language)}
                </span>
              </p>
            </div>

            {product.description && (
              <div className="rounded-2xl border border-green-200 bg-green-50/50 p-4">
                <p className="text-base leading-relaxed text-slate-800">
                  {product.description}
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Public Farmer Info */}
      <section className="rounded-3xl border-2 border-green-300 bg-green-50 p-6">
        <h2 className="text-xl font-extrabold text-green-950">
          {t("farmerInfoTitle")}
        </h2>

        <div className="mt-4 flex flex-wrap gap-4 text-base font-bold text-green-950">
          <span className="inline-flex items-center gap-2 rounded-2xl border border-green-200 bg-white px-4 py-2.5">
            <User className="h-5 w-5 text-green-700" aria-hidden="true" />
            {product.farmer?.name}
          </span>

          <span className="inline-flex items-center gap-2 rounded-2xl border border-green-200 bg-white px-4 py-2.5">
            <MapPin className="h-5 w-5 text-green-700" aria-hidden="true" />
            {product.farmer?.location}
          </span>

          <span className="inline-flex items-center gap-2 rounded-2xl border border-green-200 bg-white px-4 py-2.5">
            <ShoppingBag className="h-5 w-5 text-green-700" aria-hidden="true" />
            {t("activeListingsLabel")}: {product.farmer?.activeListingsCount}
          </span>
        </div>

        <p className="mt-4 flex items-start gap-2 text-sm font-medium text-slate-700">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-green-700" aria-hidden="true" />
          <span>{t("privacyNoticeText")}</span>
        </p>
      </section>

      {/* Direct Purchase Request Form */}
      <section className="rounded-3xl border-2 border-green-700 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-green-700 text-white">
            <Handshake className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-2xl font-extrabold text-green-950">
              {t("sendPurchaseRequestTitle")}
            </h2>
            <p className="text-sm font-semibold text-green-900">
              {t("directPaymentArrangementNotice")}
            </p>
          </div>
        </div>

        {createdRequest ? (
          <div className="mt-6 space-y-4 rounded-2xl border-2 border-green-400 bg-green-50 p-5">
            <div className="flex items-center gap-2 text-lg font-extrabold text-green-950">
              <CheckCircle2 className="h-6 w-6 text-green-700" aria-hidden="true" />
              <span>{t("requestSentSuccess")}</span>
            </div>
            <BigButton
              onClick={() => navigate(`/buyer/requests/${createdRequest.id}`)}
              fullWidth
            >
              {t("viewRequestDetailsButton")}
            </BigButton>
          </div>
        ) : (
          <>
            {requestError && (
              <div
                role="alert"
                className="mt-5 rounded-2xl border-2 border-red-400 bg-red-50 px-4 py-3 text-base font-bold text-red-900"
              >
                {requestError}
              </div>
            )}

            <form onSubmit={handleSendRequest} className="mt-5 space-y-4" noValidate>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-base font-bold text-green-950">
                    {t("requestedQuantityLabel")} ({unitLabel})
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    max={product.quantity}
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="block text-base font-bold text-green-950">
                    {t("proposedPriceLabel")}
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={proposedPrice}
                    onChange={(e) => setProposedPrice(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("optionalMessageLabel")}
                </label>
                <textarea
                  rows={2}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={t("optionalMessagePlaceholder")}
                  className={inputClass}
                />
              </div>

              <div className="rounded-2xl border border-green-300 bg-green-50 px-4 py-3 text-lg font-extrabold text-green-950">
                {t("estimatedTotalLabel")}: {t("rupeePerUnitPrefix")}
                {estimatedTotal}
              </div>

              <BigButton
                type="submit"
                icon={Send}
                disabled={submitting}
                fullWidth
              >
                {submitting ? t("pleaseWait") : t("sendPurchaseRequestButton")}
              </BigButton>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
