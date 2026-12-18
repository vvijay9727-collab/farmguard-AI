import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Bell,
  CloudSun,
  ClipboardList,
  Inbox,
  MapPinned,
  MessageSquare,
  Mic,
  ScanSearch,
  ShoppingBag,
  Sprout,
  Square,
  UserCircle,
  Volume2,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTranslation } from "../hooks/useTranslation";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import { getCombinedWeather } from "../services/weatherService";
import { getWeatherIconComponent } from "../utils/weatherIcons";
import { listMyCrops, listMyFarms } from "../services/farmService";
import { getUnitLabel, listMyProducts } from "../services/productService";
import {
  listMyOrders,
  listMyPurchaseRequests,
} from "../services/transactionService";
import { listOpenBuyerRequirements } from "../services/requirementService";
import { listConversations } from "../services/messageService";
import { listNotifications } from "../services/notificationService";
import { ActionCard } from "../components/ActionCard";
import { RecentNotificationsCard } from "../components/RecentNotificationsCard";

/**
 * Dedicated Farmer Dashboard (Section 7):
 * Displays farmer name, preferred language, summary counts (farms, crops, listed products & available stock),
 * prominent AI Assistant and Sell My Products cards, and simple navigation cards.
 */
export function FarmerDashboardPage() {
  const { user } = useAuth();
  const { t, language, languages } = useTranslation();
  const navigate = useNavigate();
  const speechSynth = useSpeechSynthesis();

  const [counts, setCounts] = useState({
    farms: null,
    crops: null,
    products: null,
    availableByUnit: null,
    requests: null,
    wanted: null,
    orders: null,
    unreadMessages: null,
    unreadNotifications: null,
  });
  const [recentNotifications, setRecentNotifications] = useState([]);
  const [weatherSummary, setWeatherSummary] = useState(null);
  const [weatherStatus, setWeatherStatus] = useState("loading");

  useEffect(() => {
    let active = true;
    async function loadSummary() {
      try {
        const [
          farms,
          crops,
          productData,
          requestData,
          wantedData,
          orderData,
          convData,
          notifData,
        ] = await Promise.all([
          listMyFarms(),
          listMyCrops(),
          listMyProducts(),
          listMyPurchaseRequests(),
          listOpenBuyerRequirements({ limit: 1, lite: true }).catch(() => null),
          listMyOrders(),
          listConversations(),
          listNotifications({ page: 1, limit: 4 }),
        ]);
        if (active) {
          setCounts({
            farms: farms.length,
            crops: crops.length,
            products:
              productData.summary?.totalCount ??
              productData.products?.length ??
              0,
            availableByUnit: productData.summary?.availableQuantityByUnit || {},
            requests: requestData.summary?.openCount ?? 0,
            wanted: wantedData?.summary?.totalOpenCount ?? 0,
            orders: orderData.summary?.totalCount ?? 0,
            unreadMessages: convData.totalUnreadCount ?? 0,
            unreadNotifications: notifData.unreadCount ?? 0,
          });
          setRecentNotifications(notifData.notifications || []);
        }

        // Load compact weather summary cleanly without blocking dashboard counts
        getCombinedWeather()
          .then((w) => {
            if (active && w?.current) {
              setWeatherSummary(w);
              setWeatherStatus("ok");
            }
          })
          .catch((err) => {
            if (active) {
              setWeatherStatus(
                err?.data?.errorCode === "NO_LOCATION_SAVED"
                  ? "no_location"
                  : "error"
              );
            }
          });
      } catch {
        // Keep dashboard usable if summary fails to load
      }
    }
    loadSummary();
    return () => {
      active = false;
    };
  }, []);

  const currentLangLabel =
    languages.find((item) => item.code === (user?.preferredLanguage || language))
      ?.nativeName || language;

  const availableQtyEntries = counts.availableByUnit
    ? Object.entries(counts.availableByUnit)
    : [];

  const availableStockSummary =
    counts.availableByUnit === null
      ? "—"
      : availableQtyEntries.length === 0
        ? t("farmerNoAvailableStock")
        : availableQtyEntries
            .map(([unit, qty]) => `${qty} ${getUnitLabel(unit, t)}`)
            .join(", ");

  const secondaryCards = [
    {
      icon: Sprout,
      titleKey: "cardMyCropsTitle",
      descKey: "cardMyCropsDesc",
      actionKey: "cardMyCropsAction",
      to: "/farmer/crops",
    },
    {
      icon: ScanSearch,
      titleKey: "cardDiseaseDetectTitle",
      descKey: "cardDiseaseDetectDesc",
      actionKey: "cardDiseaseDetectAction",
      to: "/farmer/disease-detection",
    },
    {
      icon: MapPinned,
      titleKey: "cardMyFarmTitle",
      descKey: "cardMyFarmDesc",
      actionKey: "cardMyFarmAction",
      to: "/farmer/farm",
    },
    {
      icon: Inbox,
      titleKey: "cardBuyerRequestsTitle",
      descKey: "cardBuyerRequestsDesc",
      actionKey: "cardBuyerRequestsAction",
      badge:
        counts.requests !== null
          ? `${t("countBadgeLabel")}: ${counts.requests}`
          : null,
      to: "/farmer/requests",
    },
    {
      icon: ShoppingBag,
      titleKey: "cardFarmerWantedTitle",
      descKey: "cardFarmerWantedDesc",
      actionKey: "cardFarmerWantedAction",
      badge:
        counts.wanted !== null
          ? `${t("countBadgeLabel")}: ${counts.wanted}`
          : null,
      to: "/farmer/wanted",
    },
    {
      icon: ClipboardList,
      titleKey: "cardMyOrdersTitle",
      descKey: "cardMyOrdersDesc",
      actionKey: "cardMyOrdersAction",
      badge:
        counts.orders !== null
          ? `${t("countBadgeLabel")}: ${counts.orders}`
          : null,
      to: "/farmer/orders",
    },
    {
      icon: MessageSquare,
      titleKey: "farmerMessagesCardTitle",
      descKey: "farmerMessagesCardDesc",
      actionKey: "farmerMessagesCardAction",
      badge:
        counts.unreadMessages !== null
          ? `${t("unreadBadgeLabel")}: ${counts.unreadMessages}`
          : null,
      to: "/farmer/messages",
    },
    {
      icon: weatherSummary?.current
        ? getWeatherIconComponent(weatherSummary.current.conditionKey)
        : CloudSun,
      titleKey: "cardWeatherTitle",
      descText: weatherSummary?.current
        ? t("cardWeatherLiveSummary")
            .replace("{temp}", String(weatherSummary.current.tempC))
            .replace("{humidity}", String(weatherSummary.current.humidity))
            .replace("{rain}", String(weatherSummary.current.rainChance))
        : weatherStatus === "no_location"
          ? t("cardWeatherSetLocation")
          : t("cardWeatherDesc"),
      actionKey: "cardWeatherAction",
      badge: weatherSummary?.current
        ? `${weatherSummary.current.tempC}°C`
        : null,
      to: "/farmer/weather",
    },
    {
      icon: Bell,
      titleKey: "cardNotificationsTitle",
      descKey: "cardNotificationsDesc",
      actionKey: "cardNotificationsAction",
      badge:
        counts.unreadNotifications !== null
          ? `${t("unreadBadgeLabel")}: ${counts.unreadNotifications}`
          : null,
      to: "/farmer/notifications",
    },
    {
      icon: UserCircle,
      titleKey: "cardMyProfileTitle",
      descKey: "cardMyProfileDesc",
      actionKey: "cardMyProfileAction",
      to: "/farmer/profile",
    },
  ];

  return (
    <div className="space-y-8">
      {/* Welcome Banner + Simple Summary */}
      <section className="rounded-3xl border-2 border-green-300 bg-green-50 p-6 sm:p-7">
        <span className="inline-block rounded-full bg-green-700 px-3.5 py-1 text-xs font-bold text-white">
          {t("roleLabelFarmer")}
        </span>

        <h1 className="mt-3 text-3xl font-extrabold text-green-950 sm:text-4xl">
          {t("welcomeUserPrefix")}, {user?.name}!
        </h1>
        <p className="mt-2 text-base font-medium text-slate-800 sm:text-lg">
          {t("farmerDashboardSubtitle")}
        </p>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-green-200 bg-white p-3.5 text-center">
            <span className="block text-xs font-bold text-slate-600 sm:text-sm">
              {t("farmerSummaryLanguage")}
            </span>
            <span className="mt-1 block text-lg font-extrabold text-green-950">
              {currentLangLabel}
            </span>
          </div>

          <div className="rounded-2xl border border-green-200 bg-white p-3.5 text-center">
            <span className="block text-xs font-bold text-slate-600 sm:text-sm">
              {t("farmerSummaryFarms")}
            </span>
            <span className="mt-1 block text-lg font-extrabold text-green-950">
              {counts.farms === null ? "—" : counts.farms}
            </span>
          </div>

          <div className="rounded-2xl border border-green-200 bg-white p-3.5 text-center">
            <span className="block text-xs font-bold text-slate-600 sm:text-sm">
              {t("farmerSummaryCrops")}
            </span>
            <span className="mt-1 block text-lg font-extrabold text-green-950">
              {counts.crops === null ? "—" : counts.crops}
            </span>
          </div>

          <div className="rounded-2xl border border-green-200 bg-white p-3.5 text-center">
            <span className="block text-xs font-bold text-slate-600 sm:text-sm">
              {t("farmerSummaryProducts")}
            </span>
            <span className="mt-1 block text-lg font-extrabold text-green-950">
              {counts.products === null ? "—" : counts.products}
            </span>
          </div>
        </div>
      </section>

      {/* Prominent Main Actions: Voice AI & Sell My Products */}
      <section aria-labelledby="featured-heading" className="space-y-4">
        <h2
          id="featured-heading"
          className="text-2xl font-extrabold text-green-950"
        >
          {t("farmerFeaturedHeading")}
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
          <div
            role="button"
            tabIndex={0}
            onClick={() => navigate("/farmer/ai")}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                navigate("/farmer/ai");
              }
            }}
            className="group flex w-full cursor-pointer flex-col justify-between rounded-3xl border-2 border-green-900 bg-green-800 p-6 text-left text-white shadow-md transition hover:bg-green-900 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-green-950"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-green-800">
                  <Mic className="h-9 w-9" aria-hidden="true" />
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (speechSynth.isSpeaking && speechSynth.speakingId === "farmer-ai-card") {
                      speechSynth.stop();
                    } else {
                      speechSynth.speak(
                        `${t("cardTalkAiTitle")}. ${t("cardTalkAiDesc")}`,
                        { lang: language, id: "farmer-ai-card" }
                      );
                    }
                  }}
                  aria-label={
                    speechSynth.isSpeaking && speechSynth.speakingId === "farmer-ai-card"
                      ? t("voiceStopBtn")
                      : t("voiceListenBtn")
                  }
                  className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-green-950/60 px-3 py-1.5 text-sm font-extrabold text-white hover:bg-green-950"
                >
                  {speechSynth.isSpeaking && speechSynth.speakingId === "farmer-ai-card" ? (
                    <Square className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {speechSynth.isSpeaking && speechSynth.speakingId === "farmer-ai-card"
                      ? t("voiceStopBtn")
                      : t("voiceListenBtn")}
                  </span>
                </button>
              </div>
              <h3 className="mt-5 text-2xl font-extrabold">
                {t("cardTalkAiTitle")}
              </h3>
              <p className="mt-2 text-base leading-relaxed text-green-100">
                {t("cardTalkAiDesc")}
              </p>
            </div>
            <div className="mt-6 inline-flex min-h-12 w-full items-center justify-between rounded-2xl bg-white px-5 py-3 text-base font-extrabold text-green-950">
              <span>{t("cardTalkAiAction")}</span>
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate("/farmer/products")}
            className="group flex w-full cursor-pointer flex-col justify-between rounded-3xl border-2 border-green-800 bg-green-700 p-6 text-left text-white shadow-md transition hover:bg-green-800 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-green-950"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-green-800">
                  <ShoppingBag className="h-9 w-9" aria-hidden="true" />
                </div>
                <div className="rounded-2xl bg-green-900/70 px-3.5 py-2 text-right">
                  <span className="block text-xs font-bold text-green-100">
                    {t("farmerSummaryProducts")}:{" "}
                    {counts.products === null ? "—" : counts.products}
                  </span>
                  <span className="block text-xs font-semibold text-white">
                    {t("farmerAvailableStockLabel")}: {availableStockSummary}
                  </span>
                </div>
              </div>
              <h3 className="mt-5 text-2xl font-extrabold">
                {t("cardSellProductsTitle")}
              </h3>
              <p className="mt-2 text-base leading-relaxed text-green-50">
                {t("cardSellProductsDesc")}
              </p>
            </div>
            <div className="mt-6 inline-flex min-h-12 w-full items-center justify-between rounded-2xl bg-white px-5 py-3 text-base font-extrabold text-green-950">
              <span>{t("cardSellProductsAction")}</span>
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </div>
          </button>
        </div>
      </section>

      {/* Farm, Crops, Requests, Orders, Weather, Notifications, Profile */}
      <section aria-labelledby="more-actions-heading" className="space-y-4">
        <h2
          id="more-actions-heading"
          className="text-2xl font-extrabold text-green-950"
        >
          {t("farmerMoreActionsHeading")}
        </h2>

        <div className="grid gap-5 sm:grid-cols-2">
          {secondaryCards.map((card) => (
            <ActionCard
              key={card.to}
              icon={card.icon}
              title={t(card.titleKey)}
              description={card.descText || t(card.descKey)}
              actionLabel={t(card.actionKey)}
              badge={card.badge}
              onClick={() => navigate(card.to)}
            />
          ))}
        </div>
      </section>

      <RecentNotificationsCard
        notifications={recentNotifications}
        viewAllTo="/farmer/notifications"
      />
    </div>
  );
}
