import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Eye, ImageOff, Scale } from "lucide-react";
import { useTranslation } from "../hooks/useTranslation";
import { formatLocalizedDate } from "../services/farmService";
import { getCategoryLabel, getUnitLabel } from "../services/productService";
import { fetchCompareProducts } from "../services/marketplaceService";
import { apiUrl } from "../services/api";
import { BigButton } from "../components/BigButton";

export function CompareProductsPage() {
  const [searchParams] = useSearchParams();
  const { t, language } = useTranslation();
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const rawIds = searchParams.get("ids") || "";

  useEffect(() => {
    let active = true;
    const ids = rawIds
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    async function loadCompare() {
      if (ids.length < 2 || ids.length > 3) {
        setError(t("compareSelectMoreHint"));
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");
      try {
        const items = await fetchCompareProducts(ids);
        if (active) setProducts(items);
      } catch (err) {
        if (active) setError(err.message || t("errLoadCompare"));
      } finally {
        if (active) setLoading(false);
      }
    }

    loadCompare();
    return () => {
      active = false;
    };
  }, [rawIds, t]);

  return (
    <div className="space-y-6">
      <BigButton
        variant="secondary"
        icon={ArrowLeft}
        onClick={() => navigate("/buyer/marketplace")}
      >
        {t("backToMarketplace")}
      </BigButton>

      <section className="rounded-3xl border-2 border-green-300 bg-green-50 p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-green-700 text-white">
            <Scale className="h-7 w-7" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-green-950 sm:text-3xl">
              {t("comparePageTitle")}
            </h1>
            <p className="mt-1 text-base text-slate-800">
              {t("comparePageSubtitle")}
            </p>
          </div>
        </div>
      </section>

      {loading ? (
        <div className="rounded-3xl border-2 border-green-200 bg-green-50 p-8 text-center text-lg font-bold text-green-950">
          {t("loadingMarketplace")}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-3xl border-2 border-red-400 bg-red-50 p-6 text-center text-lg font-bold text-red-900"
        >
          {error}
        </div>
      ) : (
        <div
          className={[
            "grid gap-5",
            products.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2",
          ].join(" ")}
        >
          {products.map((product) => {
            const unitLabel = getUnitLabel(product.unit, t);
            const categoryLabel = getCategoryLabel(product.category, t);

            return (
              <article
                key={product.id}
                className="flex flex-col justify-between rounded-3xl border-2 border-green-300 bg-white p-5 shadow-xs"
              >
                <div className="space-y-4">
                  <div className="h-40 w-full overflow-hidden rounded-2xl border border-green-200 bg-green-50">
                    {product.firstImage ? (
                      <img
                        src={apiUrl(product.firstImage)}
                        alt={product.productName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-green-800">
                        <ImageOff className="h-8 w-8" aria-hidden="true" />
                        <span className="text-sm font-semibold">
                          {t("noPhotoLabel")}
                        </span>
                      </div>
                    )}
                  </div>

                  <h2 className="text-2xl font-extrabold text-green-950">
                    {product.productName}
                  </h2>

                  <dl className="divide-y divide-green-100 text-base">
                    <div className="flex justify-between gap-2 py-2">
                      <dt className="font-semibold text-slate-600">
                        {t("productPriceLabel")}
                      </dt>
                      <dd className="font-extrabold text-green-950">
                        {t("rupeePerUnitPrefix")}
                        {product.pricePerUnit} {t("perUnitWord")} {unitLabel}
                      </dd>
                    </div>

                    <div className="flex justify-between gap-2 py-2">
                      <dt className="font-semibold text-slate-600">
                        {t("productQuantityLabel")}
                      </dt>
                      <dd className="font-bold text-slate-900">
                        {product.quantity} {unitLabel}
                      </dd>
                    </div>

                    <div className="flex justify-between gap-2 py-2">
                      <dt className="font-semibold text-slate-600">
                        {t("productCategoryLabel")}
                      </dt>
                      <dd className="font-semibold text-slate-900">
                        {categoryLabel}
                      </dd>
                    </div>

                    <div className="flex justify-between gap-2 py-2">
                      <dt className="font-semibold text-slate-600">
                        {t("productVarietyLabel")}
                      </dt>
                      <dd className="font-semibold text-slate-900">
                        {product.variety || "—"}
                      </dd>
                    </div>

                    <div className="flex justify-between gap-2 py-2">
                      <dt className="font-semibold text-slate-600">
                        {t("productQualityLabel")}
                      </dt>
                      <dd className="font-semibold text-slate-900">
                        {product.quality || "—"}
                      </dd>
                    </div>

                    <div className="flex justify-between gap-2 py-2">
                      <dt className="font-semibold text-slate-600">
                        {t("productLocationLabel")}
                      </dt>
                      <dd className="font-semibold text-slate-900">
                        {product.location}
                      </dd>
                    </div>

                    <div className="flex justify-between gap-2 py-2">
                      <dt className="font-semibold text-slate-600">
                        {t("productHarvestDateLabel")}
                      </dt>
                      <dd className="font-semibold text-slate-900">
                        {formatLocalizedDate(product.harvestDate, language)}
                      </dd>
                    </div>

                    <div className="flex justify-between gap-2 py-2">
                      <dt className="font-semibold text-slate-600">
                        {t("farmerByLabel")}
                      </dt>
                      <dd className="font-bold text-green-950">
                        {product.farmer?.name}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-5">
                  <BigButton
                    icon={Eye}
                    onClick={() => navigate(`/buyer/marketplace/${product.id}`)}
                    fullWidth
                  >
                    {t("viewDetailsButton")}
                  </BigButton>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
