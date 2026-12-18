import {
  CloudSun,
  Handshake,
  Mic,
  ShoppingBag,
  Sprout,
} from "lucide-react";
import { useTranslation } from "../hooks/useTranslation";
import { LanguageSelector } from "../components/LanguageSelector";
import { ActionCard } from "../components/ActionCard";

/**
 * Mobile-first landing page where users choose their preferred language
 * (English, Telugu, or Hindi) and select their role (Farmer or Buyer).
 */
export function LandingPage({ onSelectRole }) {
  const { t } = useTranslation();

  return (
    <div className="space-y-8">
      {/* Step 1: Prominent Language Selection */}
      <section className="rounded-3xl border-2 border-green-200 bg-green-50 p-5 sm:p-6">
        <LanguageSelector variant="large" />
        <p className="mt-3 text-sm font-medium text-green-900 sm:text-base">
          {t("chooseLanguageHint")}
        </p>
      </section>

      {/* Step 2: Simple Welcome Message */}
      <section className="space-y-3 text-center sm:text-left">
        <h1 className="text-3xl leading-tight font-extrabold text-green-950 sm:text-4xl">
          {t("heroTitle")}
        </h1>
        <p className="text-lg leading-relaxed text-slate-800">
          {t("heroSubtitle")}
        </p>
      </section>

      {/* Step 3: Large Role Selection Cards */}
      <section aria-labelledby="role-heading" className="space-y-4">
        <div>
          <h2
            id="role-heading"
            className="text-2xl font-extrabold text-green-950"
          >
            {t("chooseRoleTitle")}
          </h2>
          <p className="mt-1 text-base text-slate-700">{t("chooseRoleHint")}</p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <ActionCard
            icon={Sprout}
            title={t("farmerRoleTitle")}
            description={t("farmerRoleSubtitle")}
            actionLabel={t("farmerRoleCta")}
            onClick={() => onSelectRole("farmer")}
            accent="green"
          />

          <ActionCard
            icon={ShoppingBag}
            title={t("buyerRoleTitle")}
            description={t("buyerRoleSubtitle")}
            actionLabel={t("buyerRoleCta")}
            onClick={() => onSelectRole("buyer")}
            accent="emerald"
          />
        </div>
      </section>

      {/* Simple Key Benefits */}
      <section className="grid gap-4 rounded-3xl border border-green-200 bg-green-50/70 p-5 sm:grid-cols-3 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-green-700 text-white">
            <Mic className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-base font-bold text-green-950">
              {t("benefitVoiceTitle")}
            </h3>
            <p className="mt-1 text-sm text-slate-800">
              {t("benefitVoiceDesc")}
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-green-700 text-white">
            <Handshake className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-base font-bold text-green-950">
              {t("benefitDirectTitle")}
            </h3>
            <p className="mt-1 text-sm text-slate-800">
              {t("benefitDirectDesc")}
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-green-700 text-white">
            <CloudSun className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-base font-bold text-green-950">
              {t("benefitWeatherTitle")}
            </h3>
            <p className="mt-1 text-sm text-slate-800">
              {t("benefitWeatherDesc")}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
