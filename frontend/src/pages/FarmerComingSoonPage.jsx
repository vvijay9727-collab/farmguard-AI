import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Bell,
  ClipboardList,
  CloudSun,
  Clock,
  Inbox,
  Mic,
  ShoppingBag,
} from "lucide-react";
import { useTranslation } from "../hooks/useTranslation";
import { BigButton } from "../components/BigButton";

const FEATURE_META = {
  ai: { icon: Mic, titleKey: "cardTalkAiTitle" },
  sell: { icon: ShoppingBag, titleKey: "cardSellProductsTitle" },
  requests: { icon: Inbox, titleKey: "cardBuyerRequestsTitle" },
  orders: { icon: ClipboardList, titleKey: "cardMyOrdersTitle" },
  weather: { icon: CloudSun, titleKey: "cardWeatherTitle" },
  notifications: { icon: Bell, titleKey: "cardNotificationsTitle" },
};

export function FarmerComingSoonPage() {
  const { feature } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const meta = FEATURE_META[feature] || { icon: Clock, titleKey: "comingSoonBadge" };
  const Icon = meta.icon;

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <BigButton
        variant="secondary"
        icon={ArrowLeft}
        onClick={() => navigate("/farmer/dashboard")}
      >
        {t("backToDashboard")}
      </BigButton>

      <section className="rounded-3xl border-2 border-green-300 bg-green-50 p-6 text-center sm:p-8">
        <div className="mx-auto flex h-18 w-18 items-center justify-center rounded-2xl bg-green-700 text-white">
          <Icon className="h-9 w-9" aria-hidden="true" />
        </div>

        <span className="mt-5 inline-block rounded-full bg-green-200 px-4 py-1 text-sm font-bold text-green-950">
          {t("comingSoonBadge")}
        </span>

        <h1 className="mt-3 text-3xl font-extrabold text-green-950">
          {t(meta.titleKey)}
        </h1>

        <p className="mt-3 text-lg leading-relaxed text-slate-800">
          {t("comingSoonMessage")}
        </p>

        <div className="mt-7">
          <BigButton
            icon={ArrowLeft}
            onClick={() => navigate("/farmer/dashboard")}
            fullWidth
          >
            {t("backToDashboard")}
          </BigButton>
        </div>
      </section>
    </div>
  );
}
