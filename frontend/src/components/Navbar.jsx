import { Home, LogOut, Sprout } from "lucide-react";
import { useTranslation } from "../hooks/useTranslation";
import { LanguageSelector } from "./LanguageSelector";
import { NotificationBell } from "./NotificationBell";

/**
 * Simple, uncluttered top bar with brand identity, optional Home/Logout buttons, and language switcher.
 */
export function Navbar({
  showHomeButton = false,
  onHomeClick,
  showLogoutButton = false,
  onLogoutClick,
}) {
  const { t } = useTranslation();

  return (
    <header className="border-b-2 border-green-200 bg-green-50">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-green-700 text-white shadow-xs">
            <Sprout className="h-7 w-7" aria-hidden="true" />
          </div>
          <div>
            <span className="block text-xl font-extrabold tracking-tight text-green-950">
              {t("appName")}
            </span>
            <span className="block text-xs font-medium text-green-900 sm:text-sm">
              {t("appTagline")}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {showHomeButton && (
            <button
              type="button"
              onClick={onHomeClick}
              className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-2xl border-2 border-green-700 bg-white px-3.5 py-1.5 text-sm font-bold text-green-950 hover:bg-green-100 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-green-900"
            >
              <Home className="h-4 w-4" aria-hidden="true" />
              <span>{t("homeButton")}</span>
            </button>
          )}
          <LanguageSelector variant="compact" />
          <NotificationBell />
          {showLogoutButton && (
            <button
              type="button"
              onClick={onLogoutClick}
              className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-2xl border-2 border-red-700 bg-white px-3.5 py-1.5 text-sm font-bold text-red-800 hover:bg-red-50 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-red-900"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>{t("logoutButton")}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
