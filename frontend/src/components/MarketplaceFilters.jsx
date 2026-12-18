import { RotateCcw, Search, SlidersHorizontal } from "lucide-react";
import { useTranslation } from "../hooks/useTranslation";
import { CATEGORY_OPTIONS } from "../services/productService";
import { BigButton } from "./BigButton";

export function MarketplaceFilters({
  filters,
  onChange,
  onSubmit,
  onClear,
  searchInputRef,
}) {
  const { t } = useTranslation();

  const inputClass =
    "w-full rounded-2xl border-2 border-green-300 bg-white px-4 py-2.5 text-base text-slate-900 placeholder:text-slate-500 focus:border-green-700 focus:outline-none";

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-4 rounded-3xl border-2 border-green-300 bg-green-50 p-5"
    >
      {/* Search row */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-green-700"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="text"
            value={filters.search}
            onChange={(e) => onChange("search", e.target.value)}
            placeholder={t("searchCropPlaceholder")}
            className="w-full rounded-2xl border-2 border-green-300 bg-white py-3 pr-4 pl-12 text-base font-medium text-slate-900 placeholder:text-slate-500 focus:border-green-700 focus:outline-none"
          />
        </div>

        <BigButton type="submit" icon={Search}>
          {t("searchButton")}
        </BigButton>
      </div>

      {/* Filters & Sort */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className="mb-1 block text-sm font-bold text-green-950">
            {t("productCategoryLabel")}
          </label>
          <select
            value={filters.category}
            onChange={(e) => onChange("category", e.target.value)}
            className={inputClass}
          >
            <option value="">{t("allCategoriesOption")}</option>
            {CATEGORY_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {t(item.labelKey)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm font-bold text-green-950">
            {t("profileLocationLabel")}
          </label>
          <input
            type="text"
            value={filters.location}
            onChange={(e) => onChange("location", e.target.value)}
            placeholder={t("filterLocationPlaceholder")}
            className={inputClass}
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-bold text-green-950">
            {t("sortLabel")}
          </label>
          <select
            value={filters.sort}
            onChange={(e) => onChange("sort", e.target.value)}
            className={inputClass}
          >
            <option value="newest">{t("sortNewest")}</option>
            <option value="lowestPrice">{t("sortLowestPrice")}</option>
            <option value="highestPrice">{t("sortHighestPrice")}</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm font-bold text-green-950">
            {t("minPricePlaceholder")}
          </label>
          <input
            type="number"
            min="0"
            step="1"
            value={filters.minPrice}
            onChange={(e) => onChange("minPrice", e.target.value)}
            placeholder={t("minPricePlaceholder")}
            className={inputClass}
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-bold text-green-950">
            {t("maxPricePlaceholder")}
          </label>
          <input
            type="number"
            min="0"
            step="1"
            value={filters.maxPrice}
            onChange={(e) => onChange("maxPrice", e.target.value)}
            placeholder={t("maxPricePlaceholder")}
            className={inputClass}
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-bold text-green-950">
            {t("minQuantityPlaceholder")}
          </label>
          <input
            type="number"
            min="0"
            step="0.1"
            value={filters.minQuantity}
            onChange={(e) => onChange("minQuantity", e.target.value)}
            placeholder={t("minQuantityPlaceholder")}
            className={inputClass}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-3 pt-1">
        <BigButton type="submit" icon={SlidersHorizontal}>
          {t("applyFiltersButton")}
        </BigButton>

        <BigButton
          type="button"
          variant="secondary"
          icon={RotateCcw}
          onClick={onClear}
        >
          {t("clearFiltersButton")}
        </BigButton>
      </div>
    </form>
  );
}
