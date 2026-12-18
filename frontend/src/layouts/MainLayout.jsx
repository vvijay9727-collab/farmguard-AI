import { useTranslation } from "../hooks/useTranslation";
import { Navbar } from "../components/Navbar";
import { ConnectionBar } from "../components/ConnectionBar";
import { PwaUpdateBanner } from "../components/PwaUpdateBanner";

/**
 * Mobile-first page wrapper with white background, high-contrast green accents,
 * and generous spacing for readable, accessible interfaces.
 */
export function MainLayout({
  children,
  showHomeButton = false,
  onHomeClick,
  showLogoutButton = false,
  onLogoutClick,
}) {
  const { t } = useTranslation();

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <Navbar
        showHomeButton={showHomeButton}
        onHomeClick={onHomeClick}
        showLogoutButton={showLogoutButton}
        onLogoutClick={onLogoutClick}
      />
      <PwaUpdateBanner />
      <ConnectionBar />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:py-8">
        {children}
      </main>

      <footer className="border-t border-green-100 bg-green-50/70 py-5">
        <div className="mx-auto max-w-4xl px-4 text-center text-sm font-medium text-green-950">
          {t("footerNote")}
        </div>
      </footer>
    </div>
  );
}
