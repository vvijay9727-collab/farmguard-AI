import {
  Calendar,
  Check,
  Eye,
  ImageOff,
  MapPin,
  Package,
  Scale,
  User,
} from "lucide-react";
import { useTranslation } from "../hooks/useTranslation";
import { formatLocalizedDate } from "../services/farmService";
import { getCategoryLabel, getUnitLabel } from "../services/productService";
import { BigButton } from "./BigButton";
import { SmartImage } from "./SmartImage";

export function ProductCard({
  product,
  isSelectedForCompare = false,
  onToggleCompare,
  onViewDetails,
}) {
  const { t, language } = useTranslation();
  const unitLabel = getUnitLabel(product.unit, t);
  const categoryLabel = getCategoryLabel(product.category, t);

  return (
    <article className="flex flex-col justify-between rounded-3xl border-2 border-green-300 bg-white p-5 shadow-xs">
      <div className="space-y-3">
        <div className="h-44 w-full overflow-hidden rounded-2xl border border-green-200 bg-green-50">
          <SmartImage
            imageUrl={product.firstImage || product.imageUrl}
            thumbnailUrl={product.thumbnailUrl || product.firstImage}
            alt={product.productName}
            preferThumbnail
          />
        </div>

        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-extrabold text-green-950">
              {product.productName}
            </h2>
            {product.source === "voice_call" && (
              <span className="rounded-full border border-indigo-300 bg-indigo-50 px-2.5 py-0.5 text-xs font-extrabold text-indigo-950">
                {t("sourcePhoneCallBadge")}
              </span>
            )}
          </div>
          <span className="rounded-full border border-green-400 bg-green-100 px-3 py-1 text-xs font-bold text-green-950">
            {t("statusAvailable")}
          </span>
        </div>

        <p className="text-sm font-semibold text-slate-700">
          {categoryLabel}
          {product.variety ? ` • ${product.variety}` : ""}
          {product.quality ? ` • ${product.quality}` : ""}
        </p>
        {product.agmarkNumber && (
          <p className="text-xs font-bold text-slate-600">
            {t("agmarkNumberLabel")}: {product.agmarkNumber} (
            {t("agmarkNotVerifiedLabel")})
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <span className="inline-flex items-center rounded-2xl border border-green-300 bg-green-50 px-3.5 py-1.5 text-lg font-extrabold text-green-950">
            {t("rupeePerUnitPrefix")}
            {product.pricePerUnit} {t("perUnitWord")} {unitLabel}
          </span>

          <span className="inline-flex items-center gap-1.5 rounded-2xl border border-green-200 bg-white px-3.5 py-1.5 text-base font-bold text-slate-900">
            <Package className="h-4 w-4 text-green-700" aria-hidden="true" />
            {product.quantity} {unitLabel}
          </span>
        </div>

        <div className="space-y-1.5 pt-1 text-sm font-medium text-slate-800">
          <p className="flex items-center gap-2">
            <MapPin className="h-4 w-4 shrink-0 text-green-700" aria-hidden="true" />
            <span>{product.location}</span>
          </p>
          <p className="flex items-center gap-2">
            <Calendar className="h-4 w-4 shrink-0 text-green-700" aria-hidden="true" />
            <span>
              {t("productHarvestDateLabel")}:{" "}
              {formatLocalizedDate(product.harvestDate, language)}
            </span>
          </p>
          <p className="flex items-center gap-2">
            <User className="h-4 w-4 shrink-0 text-green-700" aria-hidden="true" />
            <span>
              {t("farmerByLabel")}: {product.farmer?.name}
            </span>
          </p>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-2.5 border-t border-green-100 pt-4 sm:grid-cols-2">
        <BigButton
          variant={isSelectedForCompare ? "primary" : "secondary"}
          icon={isSelectedForCompare ? Check : Scale}
          onClick={() => onToggleCompare(product.id)}
          className="px-4 text-base"
        >
          {isSelectedForCompare
            ? t("selectedToCompareLabel")
            : t("addToCompareLabel")}
        </BigButton>

        <BigButton
          icon={Eye}
          onClick={() => onViewDetails(product.id)}
          className="px-4 text-base"
        >
          {t("viewDetailsButton")}
        </BigButton>
      </div>
    </article>
  );
}
