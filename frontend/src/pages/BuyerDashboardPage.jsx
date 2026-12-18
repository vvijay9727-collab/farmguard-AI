import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Bell,
  Bot,
  ClipboardList,
  ClipboardPlus,
  Handshake,
  Inbox,
  LogOut,
  MessageSquare,
  Search,
  ShoppingBag,
  UserCircle,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTranslation } from "../hooks/useTranslation";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import {
  listMyOrders,
  listMyPurchaseRequests,
} from "../services/transactionService";
import { listMyBuyerRequirements } from "../services/requirementService";
import { listConversations } from "../services/messageService";
import { listNotifications } from "../services/notificationService";
import { ActionCard } from "../components/ActionCard";
import { RecentNotificationsCard } from "../components/RecentNotificationsCard";
import { BigButton } from "../components/BigButton";

const BUYER_TYPE_LABEL_KEYS = {
  individual: "buyerTypeIndividual",
  retailer: "buyerTypeRetailer",
  wholesaler: "buyerTypeWholesaler",
  restaurant: "buyerTypeRestaurant",
  business: "buyerTypeBusiness",
};

/**
 * Dedicated Buyer Dashboard (Section 9G):
 * Features Marketplace, Search Products, Purchase Requests, Price Negotiations,
 * My Orders, Messages, Notifications, Profile, and Logout.
 */
export function BuyerDashboardPage() {
  const { user, logout } = useAuth();
  const { t, language, languages } = useTranslation();
  const navigate = useNavigate();
  const speechSynth = useSpeechSynthesis();

  const [counts, setCounts] = useState({
    requests: null,
    wanted: null,
    negotiations: null,
    orders: null,
    unreadMessages: null,
    unreadNotifications: null,
  });
  const [recentNotifications, setRecentNotifications] = useState([]);

  useEffect(() => {
    let active = true;
    async function loadCounts() {
      try {
        const [reqData, wantedData, orderData, convData, notifData] =
          await Promise.all([
            listMyPurchaseRequests(),
            listMyBuyerRequirements({ limit: 1, lite: true }).catch(() => null),
            listMyOrders(),
            listConversations(),
            listNotifications({ page: 1, limit: 4 }),
          ]);
        if (active) {
          setCounts({
            requests: reqData.summary?.totalCount ?? 0,
            wanted: wantedData?.summary?.openCount ?? 0,
            negotiations: reqData.summary?.negotiationCount ?? 0,
            orders: orderData.summary?.totalCount ?? 0,
            unreadMessages: convData.totalUnreadCount ?? 0,
            unreadNotifications: notifData.unreadCount ?? 0,
          });
          setRecentNotifications(notifData.notifications || []);
        }
      } catch {
        // Keep dashboard usable if counts fail
      }
    }
    loadCounts();
    return () => {
      active = false;
    };
  }, []);

  const currentLangLabel =
    languages.find((item) => item.code === (user?.preferredLanguage || language))
      ?.nativeName || language;

  const buyerTypeLabel =
    t(BUYER_TYPE_LABEL_KEYS[user?.buyerType] || "buyerTypeIndividual");

  const secondaryCards = [
    {
      icon: ClipboardPlus,
      titleKey: "cardBuyerWantedTitle",
      descKey: "cardBuyerWantedDesc",
      actionKey: "cardBuyerWantedAction",
      badge:
        counts.wanted !== null
          ? `${t("countBadgeLabel")}: ${counts.wanted}`
          : null,
      to: "/buyer/requirements",
    },
    {
      icon: Inbox,
      titleKey: "cardMyRequestsTitle",
      descKey: "cardMyRequestsDesc",
      actionKey: "cardMyRequestsAction",
      badge:
        counts.requests !== null
          ? `${t("countBadgeLabel")}: ${counts.requests}`
          : null,
      to: "/buyer/requests",
    },
    {
      icon: Handshake,
      titleKey: "cardNegotiationsTitle",
      descKey: "cardNegotiationsDesc",
      actionKey: "cardNegotiationsAction",
      badge:
        counts.negotiations !== null
          ? `${t("countBadgeLabel")}: ${counts.negotiations}`
          : null,
      to: "/buyer/negotiations",
    },
    {
      icon: ClipboardList,
      titleKey: "cardBuyerOrdersTitle",
      descKey: "cardBuyerOrdersDesc",
      actionKey: "cardBuyerOrdersAction",
      badge:
        counts.orders !== null
          ? `${t("countBadgeLabel")}: ${counts.orders}`
          : null,
      to: "/buyer/orders",
    },
    {
      icon: MessageSquare,
      titleKey: "cardMessagesTitle",
      descKey: "cardMessagesDesc",
      actionKey: "cardMessagesAction",
      badge:
        counts.unreadMessages !== null
          ? `${t("unreadBadgeLabel")}: ${counts.unreadMessages}`
          : null,
      to: "/buyer/messages",
    },
    {
      icon: Bell,
      titleKey: "cardBuyerNotificationsTitle",
      descKey: "cardBuyerNotificationsDesc",
      actionKey: "cardBuyerNotificationsAction",
      badge:
        counts.unreadNotifications !== null
          ? `${t("unreadBadgeLabel")}: ${counts.unreadNotifications}`
          : null,
      to: "/buyer/notifications",
    },
    {
      icon: Bot,
      titleKey: "aiPageTitle",
      descKey: "buyerAiCardDesc",
      actionKey: "cardTalkAiAction",
      to: "/buyer/ai",
      listenId: "buyer-ai-card",
    },
    {
      icon: UserCircle,
      titleKey: "cardBuyerProfileTitle",
      descKey: "cardBuyerProfileDesc",
      actionKey: "cardBuyerProfileAction",
      to: "/buyer/profile",
    },
  ];

  function handleLogout() {
    logout();
    navigate("/", { replace: true });
  }

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <section className="rounded-3xl border-2 border-green-300 bg-green-50 p-6 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-block rounded-full bg-green-700 px-3.5 py-1 text-xs font-bold text-white">
              {t("roleLabelBuyer")}
            </span>

            <h1 className="mt-3 text-3xl font-extrabold text-green-950 sm:text-4xl">
              {t("welcomeUserPrefix")}, {user?.name}!
            </h1>
            <p className="mt-2 text-base font-medium text-slate-800 sm:text-lg">
              {t("buyerDashboardSubtitle")}
            </p>
          </div>

          <BigButton variant="secondary" icon={LogOut} onClick={handleLogout}>
            {t("logoutButton")}
          </BigButton>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="min-w-0 rounded-2xl border border-green-200 bg-white p-3.5 text-center">
            <span className="block text-xs font-bold text-slate-600 sm:text-sm">
              {t("profileBuyerTypeLabel")}
            </span>
            <span className="mt-1 block break-words text-base font-extrabold text-green-950 sm:text-lg">
              {buyerTypeLabel}
            </span>
          </div>

          <div className="min-w-0 rounded-2xl border border-green-200 bg-white p-3.5 text-center">
            <span className="block text-xs font-bold text-slate-600 sm:text-sm">
              {t("profileLocationLabel")}
            </span>
            <span className="mt-1 block truncate text-base font-extrabold text-green-950 sm:text-lg">
              {user?.location}
            </span>
          </div>

          <div className="min-w-0 rounded-2xl border border-green-200 bg-white p-3.5 text-center">
            <span className="block text-xs font-bold text-slate-600 sm:text-sm">
              {t("farmerSummaryLanguage")}
            </span>
            <span className="mt-1 block break-words text-base font-extrabold text-green-950 sm:text-lg">
              {currentLangLabel}
            </span>
          </div>
        </div>
      </section>

      {/* Prominent Main Actions: Marketplace & Search Products */}
      <section aria-labelledby="buyer-main-heading" className="space-y-4">
        <h2
          id="buyer-main-heading"
          className="text-2xl font-extrabold text-green-950"
        >
          {t("buyerMainActionsHeading")}
        </h2>

        <div className="grid gap-5 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => navigate("/buyer/marketplace")}
            className="group flex w-full cursor-pointer flex-col justify-between rounded-3xl border-2 border-green-900 bg-green-800 p-6 text-left text-white shadow-md transition hover:bg-green-900 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-green-950"
          >
            <div>
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-green-800">
                <ShoppingBag className="h-9 w-9" aria-hidden="true" />
              </div>
              <h3 className="mt-5 text-2xl font-extrabold">
                {t("cardMarketplaceTitle")}
              </h3>
              <p className="mt-2 text-base leading-relaxed text-green-100">
                {t("cardMarketplaceDesc")}
              </p>
            </div>
            <div className="mt-6 inline-flex min-h-12 w-full items-center justify-between rounded-2xl bg-white px-5 py-3 text-base font-extrabold text-green-950">
              <span>{t("cardMarketplaceAction")}</span>
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate("/buyer/marketplace?focus=search")}
            className="group flex w-full cursor-pointer flex-col justify-between rounded-3xl border-2 border-green-800 bg-green-700 p-6 text-left text-white shadow-md transition hover:bg-green-800 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-green-950"
          >
            <div>
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-green-800">
                <Search className="h-9 w-9" aria-hidden="true" />
              </div>
              <h3 className="mt-5 text-2xl font-extrabold">
                {t("cardSearchProductsTitle")}
              </h3>
              <p className="mt-2 text-base leading-relaxed text-green-50">
                {t("cardSearchProductsDesc")}
              </p>
            </div>
            <div className="mt-6 inline-flex min-h-12 w-full items-center justify-between rounded-2xl bg-white px-5 py-3 text-base font-extrabold text-green-950">
              <span>{t("cardSearchProductsAction")}</span>
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </div>
          </button>
        </div>
      </section>

      {/* Requests, Negotiations, Orders, Messages, Notifications, Profile */}
      <section aria-labelledby="buyer-more-heading" className="space-y-4">
        <h2
          id="buyer-more-heading"
          className="text-2xl font-extrabold text-green-950"
        >
          {t("buyerMoreActionsHeading")}
        </h2>

        {speechSynth.errorCode && (
          <div
            role="status"
            className="rounded-2xl border-2 border-amber-300 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-950"
          >
            {speechSynth.errorCode === "no_voice"
              ? t(
                  speechSynth.missingVoiceLang === "te"
                    ? "voiceMissingTe"
                    : speechSynth.missingVoiceLang === "hi"
                      ? "voiceMissingHi"
                      : "voiceMissingEn"
                )
              : t("voiceUnsupportedOutput")}
          </div>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          {secondaryCards.map((card) => (
            <ActionCard
              key={card.to}
              icon={card.icon}
              title={t(card.titleKey)}
              description={t(card.descKey)}
              actionLabel={t(card.actionKey)}
              badge={card.badge}
              onClick={() => navigate(card.to)}
              onListen={
                card.listenId
                  ? () => {
                      if (
                        speechSynth.isSpeaking &&
                        speechSynth.speakingId === card.listenId
                      ) {
                        speechSynth.stop();
                      } else {
                        speechSynth.speak(
                          `${t(card.titleKey)}. ${t(card.descKey)}`,
                          { lang: language, id: card.listenId }
                        );
                      }
                    }
                  : undefined
              }
              isSpeaking={
                Boolean(card.listenId) &&
                speechSynth.isSpeaking &&
                speechSynth.speakingId === card.listenId
              }
              listenLabel={t("voiceListenBtn")}
              stopLabel={t("voiceStopBtn")}
            />
          ))}
        </div>
      </section>

      <RecentNotificationsCard
        notifications={recentNotifications}
        viewAllTo="/buyer/notifications"
      />
    </div>
  );
}
