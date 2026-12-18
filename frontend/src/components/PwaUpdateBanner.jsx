import { RefreshCw, X } from "lucide-react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { useTranslation } from "../hooks/useTranslation";

export function PwaUpdateBanner() {
  const { t } = useTranslation();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) {
    return null;
  }

  return (
    <div
      role="status"
      className="border-b-2 border-green-700 bg-green-800 px-4 py-3 text-white"
    >
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3">
        <p className="text-base font-extrabold">{t("pwaNewVersionMsg")}</p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => updateServiceWorker(true)}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-white px-4 py-1.5 text-sm font-extrabold text-green-950 hover:bg-green-50"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>{t("pwaUpdateBtn")}</span>
          </button>
          <button
            type="button"
            onClick={() => setNeedRefresh(false)}
            aria-label={t("pwaDismissBtn")}
            className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-xl bg-green-900 text-white hover:bg-green-950"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
