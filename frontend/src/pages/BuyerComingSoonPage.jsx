import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Bell,
  ClipboardList,
  Clock,
  Handshake,
  Inbox,
  MessageSquare,
} from "lucide-react";
import { useTranslation } from "../hooks/useTranslation";
import { BigButton } from "../components/BigButton";

const BUYER_FEATURE_META = {
  requests: { icon: Inbox, titleKey: "cardMyRequestsTitle" },
  negotiations: { icon: Handshake, titleKey: "cardNegotiationsTitle" },
  orders: { icon: ClipboardList, titleKey: "cardBuyerOrdersTitle" },
  messages: { icon: MessageSquare, titleKey: "cardMessagesTitle" },
  notifications: { icon: Bell, titleKey: "cardBuyerNotificationsTitle" },
};

export function BuyerComingSoonPage() {
  const { feature } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const meta = BUYER_FEATURE_META[feature] || {
    icon: Clock,
    titleKey: "comingSoonBadge",
  };
  const Icon = meta.icon;

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <BigButton
        variant="secondary"
        icon={ArrowLeft}
        onClick={() => navigate("/buyer/dashboard")}
      >
        {t("backToBuyerDashboard")}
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
            onClick={() => navigate("/buyer/dashboard")}
            fullWidth
          >
            {t("backToBuyerDashboard")}
          </BigButton>
        </div>
      </section>
    </div>
  );
}
