import { Languages } from "lucide-react";
import { useTranslation } from "../hooks/useTranslation";

/**
 * Large, high-contrast language switcher for English, Telugu, and Hindi.
 * Supports "large" (prominent grid/row) and "compact" (header) layouts.
 */
export function LanguageSelector({ variant = "large" }) {
  const { language, setLanguage, languages, t } = useTranslation();
  const isCompact = variant === "compact";

  return (
    <div
      className={isCompact ? "flex items-center gap-1.5" : "w-full"}
      role="group"
      aria-label={t("chooseLanguageTitle")}
    >
      {!isCompact && (
        <div className="mb-3 flex items-center gap-2 text-green-950">
          <Languages className="h-6 w-6 text-green-700" aria-hidden="true" />
          <span className="text-lg font-bold sm:text-xl">
            {t("chooseLanguageTitle")}
          </span>
        </div>
      )}

      <div
        className={
          isCompact
            ? "flex items-center gap-1.5"
            : "grid grid-cols-3 gap-2.5 sm:gap-3"
        }
      >
        {languages.map((item) => {
          const isActive = language === item.code;
          return (
            <button
              key={item.code}
              type="button"
              onClick={() => setLanguage(item.code)}
              aria-pressed={isActive}
              className={[
                "cursor-pointer rounded-2xl font-bold transition focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-green-800",
                isCompact
                  ? "min-h-10 px-3 py-1.5 text-sm"
                  : "min-h-14 px-3 py-3 text-base sm:text-lg",
                isActive
                  ? "border-2 border-green-800 bg-green-700 text-white shadow-sm"
                  : "border-2 border-green-300 bg-white text-green-950 hover:border-green-600 hover:bg-green-50",
              ].join(" ")}
            >
              {isCompact ? item.nativeName : item.nativeName}
            </button>
          );
        })}
      </div>
    </div>
  );
}
