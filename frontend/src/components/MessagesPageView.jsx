import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ImageOff,
  MessageSquare,
  User,
} from "lucide-react";
import { useTranslation } from "../hooks/useTranslation";
import { listConversations } from "../services/messageService";
import { REQUEST_STATUS_META } from "../services/transactionService";
import { apiUrl } from "../services/api";
import { BigButton } from "./BigButton";
import { ChatPanel } from "./ChatPanel";

export function MessagesPageView({ role }) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [conversations, setConversations] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const dashboardPath =
    role === "farmer" ? "/farmer/dashboard" : "/buyer/dashboard";
  const backLabel =
    role === "farmer" ? t("backToDashboard") : t("backToBuyerDashboard");

  const loadConversations = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await listConversations();
      const items = data.conversations || [];
      setConversations(items);
      if (items.length > 0) {
        setSelectedId((prev) => prev || items[0].purchaseRequestId);
      }
    } catch (err) {
      setError(err.message || t("errLoadMessages"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  function handleConversationRead(conversationId) {
    setConversations((prev) =>
      prev.map((item) =>
        item.purchaseRequestId === conversationId
          ? { ...item, unreadCount: 0 }
          : item
      )
    );
  }

  const selectedConversation =
    conversations.find((c) => c.purchaseRequestId === selectedId) || null;

  return (
    <div className="space-y-6">
      <BigButton
        variant="secondary"
        icon={ArrowLeft}
        onClick={() => navigate(dashboardPath)}
      >
        {backLabel}
      </BigButton>

      <section className="rounded-3xl border-2 border-green-300 bg-green-50 p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-green-700 text-white">
            <MessageSquare className="h-7 w-7" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-green-950 sm:text-3xl">
              {t("messagesPageTitle")}
            </h1>
            <p className="mt-1 text-base text-slate-800">
              {t("messagesPageSubtitle")}
            </p>
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border-2 border-red-400 bg-red-50 px-4 py-3 text-base font-bold text-red-900"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-3xl border-2 border-green-200 bg-green-50 p-8 text-center text-lg font-bold text-green-950">
          {t("loadingConversations")}
        </div>
      ) : conversations.length === 0 ? (
        <div className="rounded-3xl border-2 border-green-200 bg-green-50 p-8 text-center">
          <p className="text-xl font-extrabold text-green-950">
            {t("emptyConversationsTitle")}
          </p>
          <p className="mt-2 text-base text-slate-800">
            {t("emptyConversationsHint")}
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-5">
          {/* Conversations List */}
          <div className="space-y-3 lg:col-span-2">
            {conversations.map((conv) => {
              const isSelected = conv.purchaseRequestId === selectedId;
              const statusMeta =
                REQUEST_STATUS_META[conv.requestStatus] ||
                REQUEST_STATUS_META.pending;

              return (
                <button
                  key={conv.purchaseRequestId}
                  type="button"
                  onClick={() => setSelectedId(conv.purchaseRequestId)}
                  className={[
                    "flex w-full cursor-pointer items-start gap-3 rounded-2xl border-2 p-4 text-left transition",
                    isSelected
                      ? "border-green-700 bg-green-50 shadow-xs"
                      : "border-green-200 bg-white hover:border-green-400",
                  ].join(" ")}
                >
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-green-200 bg-green-50">
                    {conv.product?.firstImage ? (
                      <img
                        src={apiUrl(conv.product.firstImage)}
                        alt={conv.product.productName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-green-800">
                        <ImageOff className="h-5 w-5" aria-hidden="true" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-base font-extrabold text-green-950">
                        {conv.product?.productName}
                      </span>
                      {conv.unreadCount > 0 && (
                        <span className="shrink-0 rounded-full bg-green-700 px-2.5 py-0.5 text-xs font-extrabold text-white">
                          {t("unreadBadgeLabel")}: {conv.unreadCount}
                        </span>
                      )}
                    </div>

                    <p className="flex items-center gap-1 text-sm font-semibold text-slate-700">
                      <User className="h-3.5 w-3.5 text-green-700" aria-hidden="true" />
                      <span className="truncate">{conv.otherParty?.name}</span>
                    </p>

                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs text-slate-600">
                        {conv.lastMessage?.content || t("noMessagesYet")}
                      </p>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-bold ${statusMeta.badgeClass}`}
                      >
                        {t(statusMeta.labelKey)}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Chat Panel */}
          <div className="lg:col-span-3">
            {selectedConversation && (
              <div className="space-y-3">
                <div className="rounded-2xl border border-green-200 bg-green-50 px-4 py-3">
                  <p className="text-lg font-extrabold text-green-950">
                    {selectedConversation.product?.productName} —{" "}
                    {selectedConversation.otherParty?.name}
                  </p>
                </div>

                <ChatPanel
                  key={selectedConversation.purchaseRequestId}
                  purchaseRequestId={selectedConversation.purchaseRequestId}
                  orderId={selectedConversation.orderId}
                  onMessagesRead={handleConversationRead}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
