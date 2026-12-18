import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Scale,
  ShoppingBag,
} from "lucide-react";
import { useTranslation } from "../hooks/useTranslation";
import { useLowData } from "../context/LowDataContext";
import { fetchMarketplaceProducts } from "../services/marketplaceService";
import { BigButton } from "../components/BigButton";
import { MarketplaceFilters } from "../components/MarketplaceFilters";
import { ProductCard } from "../components/ProductCard";
import { OfflineNoticeBar } from "../components/OfflineNoticeBar";

const INITIAL_FILTERS = {
  search: "",
  category: "",
  location: "",
  minPrice: "",
  maxPrice: "",
  minQuantity: "",
  sort: "newest",
};

export function MarketplacePage() {
  const { t } = useTranslation();
  const { lowDataMode } = useLowData();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const searchInputRef = useRef(null);

  const [draftFilters, setDraftFilters] = useState(INITIAL_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(INITIAL_FILTERS);
  const [page, setPage] = useState(1);

  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 12,
    totalItems: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  const [selectedCompareIds, setSelectedCompareIds] = useState([]);
  const [compareWarning, setCompareWarning] = useState("");
  const [cacheMeta, setCacheMeta] = useState({ fromCache: false, savedAt: null });

  useEffect(() => {
    if (searchParams.get("focus") === "search" && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [searchParams]);

  const loadProducts = useCallback(
    async (filtersToLoad, pageToLoad, append = false) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setError("");
      try {
        const data = await fetchMarketplaceProducts({
          ...filtersToLoad,
          page: pageToLoad,
          limit: lowDataMode ? 6 : 12,
          lite: lowDataMode,
        });
        setProducts((prev) =>
          append ? [...prev, ...(data.products || [])] : data.products || []
        );
        setCacheMeta({
          fromCache: Boolean(data._fromCache),
          savedAt: data._savedAt || null,
        });
        if (data.pagination) {
          setPagination(data.pagination);
        }
      } catch (err) {
        setError(err.message || t("errLoadMarketplace"));
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [t, lowDataMode]
  );

  useEffect(() => {
    const append = lowDataMode && page > 1;
    loadProducts(appliedFilters, page, append);
  }, [appliedFilters, page, lowDataMode, loadProducts]);

  // Reset to page 1 when switching between Normal and Low-Data modes cleanly
  useEffect(() => {
    setPage(1);
  }, [lowDataMode]);

  function handleFilterChange(field, value) {
    setDraftFilters((prev) => ({ ...prev, [field]: value }));
  }

  function handleApplyFilters(event) {
    event.preventDefault();
    setError("");
    if (
      draftFilters.minPrice !== "" &&
      draftFilters.maxPrice !== "" &&
      Number(draftFilters.minPrice) > Number(draftFilters.maxPrice)
    ) {
      setError(t("errInvalidPriceRange"));
      return;
    }
    setPage(1);
    setAppliedFilters({ ...draftFilters });
  }

  function handleClearFilters() {
    setError("");
    setDraftFilters(INITIAL_FILTERS);
    setPage(1);
    setAppliedFilters(INITIAL_FILTERS);
  }

  function handleToggleCompare(productId) {
    setCompareWarning("");
    setSelectedCompareIds((prev) => {
      if (prev.includes(productId)) {
        return prev.filter((id) => id !== productId);
      }
      if (prev.length >= 3) {
        setCompareWarning(t("compareLimitWarning"));
        return prev;
      }
      return [...prev, productId];
    });
  }

  function handleOpenCompare() {
    if (selectedCompareIds.length < 2) return;
    navigate(
      `/buyer/compare?ids=${encodeURIComponent(selectedCompareIds.join(","))}`
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BigButton
          variant="secondary"
          icon={ArrowLeft}
          onClick={() => navigate("/buyer/dashboard")}
        >
          {t("backToBuyerDashboard")}
        </BigButton>
      </div>

      <section className="rounded-3xl border-2 border-green-300 bg-green-50 p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-green-700 text-white">
            <ShoppingBag className="h-7 w-7" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-green-950 sm:text-3xl">
              {t("marketplaceTitle")}
            </h1>
            <p className="mt-1 text-base text-slate-800">
              {t("marketplaceSubtitle")}
            </p>
          </div>
        </div>
      </section>

      <MarketplaceFilters
        filters={draftFilters}
        onChange={handleFilterChange}
        onSubmit={handleApplyFilters}
        onClear={handleClearFilters}
        searchInputRef={searchInputRef}
      />

      {cacheMeta.fromCache && (
        <OfflineNoticeBar
          fromCache={cacheMeta.fromCache}
          savedAt={cacheMeta.savedAt}
          isMarketplace
        />
      )}

      {/* Compare Bar */}
      {selectedCompareIds.length > 0 && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-green-700 bg-green-50 p-4">
          <div>
            <p className="text-base font-extrabold text-green-950">
              {selectedCompareIds.length} {t("compareBarSelectedCount")}
            </p>
            {selectedCompareIds.length < 2 && (
              <p className="text-sm font-medium text-slate-700">
                {t("compareSelectMoreHint")}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2.5">
            <BigButton
              icon={Scale}
              disabled={selectedCompareIds.length < 2}
              onClick={handleOpenCompare}
            >
              {t("compareSelectedButton")} ({selectedCompareIds.length})
            </BigButton>

            <BigButton
              variant="secondary"
              onClick={() => {
                setSelectedCompareIds([]);
                setCompareWarning("");
              }}
            >
              {t("clearCompareButton")}
            </BigButton>
          </div>
        </section>
      )}

      {compareWarning && (
        <div
          role="alert"
          className="rounded-2xl border-2 border-amber-400 bg-amber-50 px-4 py-3 text-base font-bold text-amber-950"
        >
          {compareWarning}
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
          {t("loadingMarketplace")}
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-3xl border-2 border-green-200 bg-green-50 p-8 text-center">
          <ShoppingBag
            className="mx-auto h-12 w-12 text-green-700"
            aria-hidden="true"
          />
          <p className="mt-3 text-xl font-extrabold text-green-950">
            {t("emptyMarketplaceTitle")}
          </p>
          <p className="mt-2 text-base text-slate-800">
            {t("emptyMarketplaceHint")}
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-slate-700">
            <span>
              {pagination.totalItems} {t("totalProductsSuffix")}
            </span>
            <span>
              {t("pageIndicatorPrefix")} {pagination.page}{" "}
              {t("pageIndicatorOf")} {pagination.totalPages}
            </span>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                isSelectedForCompare={selectedCompareIds.includes(product.id)}
                onToggleCompare={handleToggleCompare}
                onViewDetails={(id) => navigate(`/buyer/marketplace/${id}`)}
              />
            ))}
          </div>

          {/* Pagination: Load more in Low-data mode (6/page), standard pages in Normal mode (12/page) */}
          {pagination.totalPages > 1 &&
            (lowDataMode ? (
              pagination.page < pagination.totalPages && (
                <div className="flex justify-center pt-2">
                  <BigButton
                    variant="secondary"
                    disabled={loadingMore}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    {loadingMore ? t("pleaseWait") : t("lowDataLoadMoreBtn")}
                  </BigButton>
                </div>
              )
            ) : (
              <div className="flex items-center justify-center gap-4 pt-2">
                <BigButton
                  variant="secondary"
                  icon={ChevronLeft}
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  {t("previousPageButton")}
                </BigButton>

                <span className="text-base font-extrabold text-green-950">
                  {pagination.page} / {pagination.totalPages}
                </span>

                <BigButton
                  variant="secondary"
                  icon={ChevronRight}
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() =>
                    setPage((p) => Math.min(pagination.totalPages, p + 1))
                  }
                >
                  {t("nextPageButton")}
                </BigButton>
              </div>
            ))}
        </>
      )}
    </div>
  );
}
