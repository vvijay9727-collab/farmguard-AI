import { useCallback, useEffect, useRef, useState } from "react";
import { Check, MessageSquare, RefreshCw, Send } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useLowData } from "../context/LowDataContext";
import { useTranslation } from "../hooks/useTranslation";
import {
  getConversationMessages,
  markConversationRead,
  sendMessage,
} from "../services/messageService";
import { BigButton } from "./BigButton";

const POLL_INTERVAL_MS = 12000;

function formatMessageTime(dateValue, language) {
  if (!dateValue) return "";
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return "";
  const localeMap = { en: "en-IN", te: "te-IN", hi: "hi-IN" };
  return date.toLocaleString(localeMap[language] || "en-IN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Simple, accessible direct chat panel with backend-confirmed sent state
 * and visibility-aware 12s polling (pauses when tab is hidden).
 */
export function ChatPanel({ purchaseRequestId, orderId, onMessagesRead }) {
  const { user } = useAuth();
  const { lowDataMode } = useLowData();
  const { t, language } = useTranslation();

  const conversationId = purchaseRequestId || orderId;
  const [messages, setMessages] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    totalPages: 1,
    totalItems: 0,
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [lastSentId, setLastSentId] = useState(null);

  const listEndRef = useRef(null);

  const fetchMessages = useCallback(
    async ({ silent = false } = {}) => {
      if (!conversationId) return;
      if (!silent) {
        setLoading(true);
        setLoadError("");
      }
      try {
        const data = await getConversationMessages(conversationId, 1, 50);
        setMessages(data.messages || []);
        if (data.pagination) setPagination(data.pagination);

        const markRes = await markConversationRead(conversationId);
        if (markRes?.markedCount > 0 && onMessagesRead) {
          onMessagesRead(conversationId);
        }
      } catch (err) {
        if (!silent) {
          setLoadError(err.message || t("errLoadMessages"));
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [conversationId, onMessagesRead, t]
  );

  useEffect(() => {
    fetchMessages({ silent: false });
  }, [fetchMessages]);

  // Poll every 12 seconds ONLY while mounted, tab is visible, AND Low-data mode is OFF
  useEffect(() => {
    if (!conversationId || lowDataMode) return undefined;

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchMessages({ silent: true });
      }
    }, POLL_INTERVAL_MS);

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        fetchMessages({ silent: true });
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [conversationId, lowDataMode, fetchMessages]);

  async function handleSend(event) {
    event.preventDefault();
    setSendError("");

    const trimmed = draft.trim();
    if (!trimmed) {
      setSendError(t("errEmptyMessage"));
      return;
    }
    if (trimmed.length > 1000) {
      setSendError(t("errMessageTooLong"));
      return;
    }

    setSending(true);
    try {
      const saved = await sendMessage({
        purchaseRequestId,
        orderId,
        content: trimmed,
      });
      setMessages((prev) => [...prev, saved]);
      setDraft("");
      setLastSentId(saved.id);
      window.setTimeout(() => {
        listEndRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 50);
    } catch (err) {
      setSendError(
        err?.needsInternet
          ? t("offlineNeedsInternet")
          : err.message || t("messageFailedLabel")
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="rounded-3xl border-2 border-green-300 bg-white p-5 shadow-xs sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-green-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-green-700 text-white">
            <MessageSquare className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-green-950">
              {t("chatTitle")}
            </h2>
            <p className="text-xs font-semibold text-slate-600">
              {pagination.totalItems} {t("farmerMessagesCardTitle")}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => fetchMessages({ silent: false })}
          className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-green-300 bg-green-50 px-3 py-1.5 text-xs font-extrabold text-green-950 hover:bg-green-100"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>{t("lowDataChatManualRefreshBtn")}</span>
        </button>
      </div>

      {/* Messages List */}
      <div className="mt-4 max-h-96 space-y-3 overflow-y-auto rounded-2xl border border-green-200 bg-green-50/40 p-4">
        {loading ? (
          <p className="text-center text-base font-bold text-green-950">
            {t("loadingMessages")}
          </p>
        ) : loadError ? (
          <p className="text-center text-base font-bold text-red-900">
            {loadError}
          </p>
        ) : messages.length === 0 ? (
          <p className="text-center text-base font-medium text-slate-700">
            {t("noMessagesYet")}
          </p>
        ) : (
          messages.map((msg) => {
            const isMine = msg.senderId === user?.id;
            return (
              <div
                key={msg.id}
                className={`flex ${isMine ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={[
                    "max-w-[85%] rounded-2xl px-4 py-3 text-base shadow-xs",
                    isMine
                      ? "bg-green-700 text-white"
                      : "border border-green-300 bg-white text-slate-900",
                  ].join(" ")}
                >
                  <p className="whitespace-pre-wrap break-words leading-relaxed">
                    {msg.content}
                  </p>
                  <div
                    className={[
                      "mt-1.5 flex items-center justify-end gap-2 text-xs",
                      isMine ? "text-green-100" : "text-slate-500",
                    ].join(" ")}
                  >
                    <span>{formatMessageTime(msg.createdAt, language)}</span>
                    {isMine && lastSentId === msg.id && (
                      <span className="inline-flex items-center gap-0.5 font-bold">
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        {t("messageSentLabel")}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={listEndRef} />
      </div>

      {/* Send Error */}
      {sendError && (
        <div
          role="alert"
          className="mt-4 rounded-2xl border-2 border-red-400 bg-red-50 px-4 py-3 text-base font-bold text-red-900"
        >
          {t("messageFailedLabel")}: {sendError}
        </div>
      )}

      {/* Message Composer */}
      <form onSubmit={handleSend} className="mt-4 space-y-3" noValidate>
        <textarea
          rows={2}
          maxLength={1000}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t("messagePlaceholder")}
          className="w-full rounded-2xl border-2 border-green-300 bg-white px-4 py-3 text-base text-slate-900 placeholder:text-slate-500 focus:border-green-700 focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-semibold text-slate-600">
            {draft.length} / 1000
          </span>

          <BigButton type="submit" icon={Send} disabled={sending}>
            {sending ? t("pleaseWait") : t("sendMessageButton")}
          </BigButton>
        </div>
      </form>
    </section>
  );
}
