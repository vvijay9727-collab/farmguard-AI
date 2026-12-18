import { useState } from "react";
import { Image as ImageIcon, ImageOff } from "lucide-react";
import { useLowData } from "../context/LowDataContext";
import { useTranslation } from "../hooks/useTranslation";
import { apiUrl } from "../services/api";

/**
 * Data-aware image component:
 * - Normal mode: native lazy loading + responsive srcSet when thumbnail differs from full image.
 * - Low-data mode: shows lightweight placeholder with "Tap to load photo" button; loads only when tapped.
 */
export function SmartImage({
  imageUrl,
  thumbnailUrl,
  alt,
  preferThumbnail = false,
  className = "h-full w-full object-cover",
}) {
  const { lowDataMode } = useLowData();
  const { t } = useTranslation();
  const [userLoaded, setUserLoaded] = useState(false);

  const primarySrc = preferThumbnail
    ? thumbnailUrl || imageUrl
    : imageUrl || thumbnailUrl;

  if (!primarySrc) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-green-800">
        <ImageOff className="h-9 w-9" aria-hidden="true" />
        <span className="text-sm font-semibold">{t("noPhotoLabel")}</span>
      </div>
    );
  }

  if (lowDataMode && !userLoaded) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-green-50 p-3 text-center">
        <ImageIcon className="h-7 w-7 text-green-800" aria-hidden="true" />
        <span className="text-xs font-bold text-slate-700">
          {t("lowDataPhotoPausedLabel")}
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setUserLoaded(true);
          }}
          className="min-h-10 cursor-pointer rounded-xl border-2 border-green-700 bg-white px-3.5 py-1.5 text-xs font-extrabold text-green-950 hover:bg-green-100"
        >
          {t("lowDataTapToLoadPhoto")}
        </button>
      </div>
    );
  }

  const hasResponsivePair =
    !preferThumbnail &&
    thumbnailUrl &&
    imageUrl &&
    thumbnailUrl !== imageUrl;
  const selectedImageUrl = apiUrl(lowDataMode ? thumbnailUrl || imageUrl : primarySrc);

  return (
    <img
      src={selectedImageUrl}
      srcSet={
        hasResponsivePair
          ? `${apiUrl(thumbnailUrl)} 320w, ${apiUrl(imageUrl)} 1024w`
          : undefined
      }
      sizes={hasResponsivePair ? "(max-width: 640px) 320px, 640px" : undefined}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={className}
    />
  );
}
