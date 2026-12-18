import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Bot,
  HelpCircle,
  History,
  Languages,
  Loader2,
  Mic,
  MicOff,
  PlusCircle,
  RefreshCw,
  Send,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  WifiOff,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useConnection } from "../context/ConnectionContext";
import { useTranslation } from "../hooks/useTranslation";
import { useSpeechRecognition } from "../hooks/useSpeechRecognition";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import {
  searchOfflineFaq,
  seedAndLoadFaqEntries,
} from "../offline/faqSearch";
import {
  deleteAiConversation,
  getAiConversation,
  listAiConversations,
  sendAiMessage,
} from "../services/aiService";

const MAX_LENGTH = 1000;

const FAQ_CATEGORIES = [
  "all",
  "leaves_pests",
  "water_irrigation",
  "soil_nutrients",
  "crops_harvest",
  "safety_expert",
];

const LANG_OPTIONS = [
  { code: "te", label: "తెలుగు", bcp47: "te-IN", sampleKey: "voiceSampleTestTe", nameKey: "voiceLangNameTe" },
  { code: "hi", label: "हिंदी", bcp47: "hi-IN", sampleKey: "voiceSampleTestHi", nameKey: "voiceLangNameHi" },
  { code: "en", label: "English", bcp47: "en-IN", sampleKey: "voiceSampleTestEn", nameKey: "voiceLangNameEn" },
];

function formatTime(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatDateShort(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

function getMissingVoiceKey(langCode) {
  if (langCode === "te") return "voiceMissingTe";
  if (langCode === "hi") return "voiceMissingHi";
  return "voiceMissingEn";
}

function getRecognitionErrorKey(code) {
  switch (code) {
    case "unsupported":
      return "voiceErrUnsupported";
    case "permission_denied":
      return "voiceErrPermissionDenied";
    case "no_microphone":
      return "voiceErrNoMic";
    case "no_speech":
      return "voiceErrNoSpeech";
    case "network":
      return "voiceErrNetwork";
    case "language_not_supported":
      return "voiceErrLangNotSupported";
    case "offline":
      return "voiceErrOffline";
    default:
      return "voiceErrGeneric";
  }
}

/**
 * Safely renders AI response lines as React paragraphs (no HTML injection).
 */
function SafeMessageText({ text }) {
  const lines = String(text || "").split(/\r?\n/);
  return (
    <div className="space-y-1.5 text-base leading-relaxed">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="h-1" aria-hidden="true" />;
        }
        return (
          <p key={idx} className="break-words">
            {trimmed}
          </p>
        );
      })}
    </div>
  );
}

function mapClientErrorKey(err) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return "aiErrOffline";
  }
  const code = err?.data?.errorCode;
  if (code === "AI_MISSING_KEY" || code === "AI_INVALID_KEY") {
    return "aiErrNotConfigured";
  }
  if (code === "AI_QUOTA_EXCEEDED" || code === "RATE_LIMIT" || err?.status === 429) {
    return "aiErrRateLimit";
  }
  if (code === "AI_TIMEOUT" || err?.status === 504) {
    return "aiErrTimeout";
  }
  if (code === "AI_EMPTY_RESPONSE") {
    return "aiErrEmpty";
  }
  if (code === "MESSAGE_TOO_LONG") {
    return "aiErrTooLong";
  }
  if (code === "VALIDATION_ERROR") {
    return "aiErrValidation";
  }
  if (
    code === "AI_NETWORK_ERROR" ||
    err?.name === "TypeError" ||
    String(err?.message || "").toLowerCase().includes("failed to fetch") ||
    String(err?.message || "").toLowerCase().includes("networkerror")
  ) {
    return "aiErrServerUnreachable";
  }
  return "aiErrUnknown";
}

export function AiAssistantPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { status: connectionStatus } = useConnection();
  const { t, language: uiLanguage } = useTranslation();

  const [aiLanguage, setAiLanguage] = useState(
    () => user?.preferredLanguage || uiLanguage || "en"
  );
  const [conversationId, setConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [errorKey, setErrorKey] = useState("");
  const [pendingRetry, setPendingRetry] = useState(null);

  const [showPastChats, setShowPastChats] = useState(false);
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);
  const [showVoiceHelp, setShowVoiceHelp] = useState(false);
  const [conversations, setConversations] = useState([]);
  const [loadingChats, setLoadingChats] = useState(false);
  const [loadingConversation, setLoadingConversation] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [statusNotice, setStatusNotice] = useState("");

  // Step 10 voice preferences (exact spec defaults)
  const [autoSendAfterSpeak, setAutoSendAfterSpeak] = useState(false);
  const [autoReadVoiceAnswers, setAutoReadVoiceAnswers] = useState(true);
  const [autoReadTypedAnswers, setAutoReadTypedAnswers] = useState(false);

  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [faqEntries, setFaqEntries] = useState([]);
  const [faqCategory, setFaqCategory] = useState("all");
  const [faqResults, setFaqResults] = useState([]);
  const [faqSearchedQuery, setFaqSearchedQuery] = useState("");
  const [selectedFaqEntry, setSelectedFaqEntry] = useState(null);
  const [loadingFaq, setLoadingFaq] = useState(false);

  const messagesEndRef = useRef(null);
  const draftRef = useRef(draft);
  const prefixBeforeVoiceRef = useRef("");
  const usedVoiceRef = useRef(false);
  const autoSendRef = useRef(autoSendAfterSpeak);
  const autoReadVoiceRef = useRef(autoReadVoiceAnswers);
  const autoReadTypedRef = useRef(autoReadTypedAnswers);
  const aiLanguageRef = useRef(aiLanguage);

  draftRef.current = draft;
  autoSendRef.current = autoSendAfterSpeak;
  autoReadVoiceRef.current = autoReadVoiceAnswers;
  autoReadTypedRef.current = autoReadTypedAnswers;
  aiLanguageRef.current = aiLanguage;

  const dashboardPath = user?.role === "buyer" ? "/buyer/dashboard" : "/farmer/dashboard";

  const effectiveOnline =
    isOnline &&
    connectionStatus !== "offline" &&
    (typeof navigator === "undefined" || navigator.onLine !== false);
  const savedFaqMode = !effectiveOnline;

  const speechSynth = useSpeechSynthesis();

  useEffect(() => {
    let active = true;
    setLoadingFaq(true);
    seedAndLoadFaqEntries(aiLanguage)
      .then((entries) => {
        if (!active) return;
        setFaqEntries(entries);
        if (faqSearchedQuery.trim()) {
          searchOfflineFaq(faqSearchedQuery, aiLanguage, 3).then((matches) => {
            if (active) setFaqResults(matches);
          });
        }
        if (selectedFaqEntry?.topicId) {
          const matchingLangEntry = entries.find(
            (item) => item.topicId === selectedFaqEntry.topicId
          );
          if (matchingLangEntry) {
            setSelectedFaqEntry(matchingLangEntry);
          }
        }
      })
      .finally(() => {
        if (active) setLoadingFaq(false);
      });
    return () => {
      active = false;
    };
  }, [aiLanguage]); // eslint-disable-line react-hooks/exhaustive-deps

  const runOfflineFaqSearch = async (queryText, lang = aiLanguageRef.current) => {
    const trimmed = String(queryText || "").trim();
    speechSynth.stop();
    speechSynth.clearError();
    setSelectedFaqEntry(null);
    setFaqSearchedQuery(trimmed);
    if (!trimmed) {
      setFaqResults([]);
      return;
    }
    const matches = await searchOfflineFaq(trimmed, lang, 3);
    setFaqResults(matches);
    setDraft("");
    usedVoiceRef.current = false;
  };

  const submitQuestionText = async (rawText, { method = "text", langOverride } = {}) => {
    const trimmed = String(rawText || "").trim();
    const targetLang = langOverride || aiLanguageRef.current;

    if (!trimmed) {
      setErrorKey("aiErrValidation");
      return;
    }
    if (trimmed.length > MAX_LENGTH) {
      setErrorKey("aiErrTooLong");
      return;
    }

    if (savedFaqMode) {
      await runOfflineFaqSearch(trimmed, targetLang);
      return;
    }

    speechSynth.stop();
    speechSynth.clearError();

    const localId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const optimisticUserMsg = {
      id: localId,
      role: "user",
      content: trimmed,
      language: targetLang,
      inputMethod: method,
      status: "sending",
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimisticUserMsg]);
    setDraft("");
    usedVoiceRef.current = false;

    await dispatchQuestion({
      text: trimmed,
      lang: targetLang,
      inputMethod: method,
      targetLocalId: localId,
    });
  };

  const speechRec = useSpeechRecognition({
    language: aiLanguage,
    beforeStart: () => {
      speechSynth.stop();
      speechSynth.clearError();
      setErrorKey("");
      prefixBeforeVoiceRef.current = draftRef.current.trim();
    },
    onTranscript: (spokenText) => {
      const prefix = prefixBeforeVoiceRef.current;
      const combined = prefix ? `${prefix} ${spokenText}`.trim() : spokenText;
      usedVoiceRef.current = true;
      setDraft(combined.slice(0, MAX_LENGTH));
    },
    onFinalResult: (spokenFinal) => {
      const prefix = prefixBeforeVoiceRef.current;
      const combined = (prefix ? `${prefix} ${spokenFinal}`.trim() : spokenFinal).slice(
        0,
        MAX_LENGTH
      );
      usedVoiceRef.current = true;
      setDraft(combined);

      if (autoSendRef.current && combined && !sending) {
        submitQuestionText(combined, {
          method: "voice",
          langOverride: aiLanguageRef.current,
        });
      }
    },
  });

  useEffect(() => {
    function handleOnline() {
      setIsOnline(true);
    }
    function handleOffline() {
      setIsOnline(false);
    }
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Stop speech whenever selected answer language or UI language changes
  useEffect(() => {
    speechSynth.stop();
    speechSynth.clearError();
  }, [aiLanguage, uiLanguage]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  async function refreshPastChats() {
    setLoadingChats(true);
    try {
      const data = await listAiConversations({ page: 1, limit: 20 });
      setConversations(data.conversations || []);
    } catch {
      // Keep UI usable even if past-chat list temporarily fails
    } finally {
      setLoadingChats(false);
    }
  }

  useEffect(() => {
    if (isOnline) {
      refreshPastChats();
    }
  }, [isOnline]);

  function handleNewChat() {
    speechSynth.stop();
    speechRec.abortListening();
    setConversationId(null);
    setMessages([]);
    setErrorKey("");
    setPendingRetry(null);
    setStatusNotice("");
    setShowPastChats(false);
  }

  async function handleOpenConversation(id) {
    speechSynth.stop();
    setLoadingConversation(true);
    setErrorKey("");
    setPendingRetry(null);
    setStatusNotice("");
    try {
      const data = await getAiConversation(id);
      setConversationId(data.conversationId);
      setMessages(data.messages || []);
      setShowPastChats(false);
    } catch (err) {
      setErrorKey(mapClientErrorKey(err));
    } finally {
      setLoadingConversation(false);
    }
  }

  async function handleDeleteConversation(id) {
    setDeletingId(id);
    setErrorKey("");
    try {
      await deleteAiConversation(id);
      setConversations((prev) => prev.filter((c) => c.conversationId !== id));
      if (conversationId === id) {
        speechSynth.stop();
        setConversationId(null);
        setMessages([]);
      }
      setConfirmDeleteId(null);
      setStatusNotice(t("aiChatDeleted"));
    } catch (err) {
      setErrorKey(mapClientErrorKey(err));
    } finally {
      setDeletingId(null);
    }
  }

  async function dispatchQuestion({ text, lang, inputMethod = "text", targetLocalId }) {
    setErrorKey("");
    setPendingRetry(null);
    setStatusNotice("");
    speechSynth.stop();

    if (!isOnline || (typeof navigator !== "undefined" && navigator.onLine === false)) {
      setMessages((prev) =>
        prev.map((m) => (m.id === targetLocalId ? { ...m, status: "failed" } : m))
      );
      setErrorKey(inputMethod === "voice" ? "voiceErrOffline" : "aiErrOffline");
      setPendingRetry({
        localId: targetLocalId,
        message: text,
        language: lang,
        inputMethod,
      });
      return;
    }

    setSending(true);
    try {
      const data = await sendAiMessage({
        message: text,
        language: lang,
        conversationId,
        inputMethod,
      });

      const replyLang = data.language || lang;
      const replyMsg = data.assistantMessage || {
        id: `ai-${Date.now()}`,
        role: "assistant",
        content: data.answer,
        language: replyLang,
        inputMethod,
        status: "sent",
        createdAt: new Date().toISOString(),
      };

      setConversationId(data.conversationId);
      setMessages((prev) => {
        const cleaned = prev.map((m) =>
          m.id === targetLocalId
            ? {
                ...(data.userMessage || m),
                inputMethod: data.userMessage?.inputMethod || inputMethod,
                status: "sent",
              }
            : m
        );
        return [...cleaned, replyMsg];
      });
      refreshPastChats();

      const shouldAutoRead =
        (inputMethod === "voice" && autoReadVoiceRef.current) ||
        (inputMethod !== "voice" && autoReadTypedRef.current);

      if (shouldAutoRead) {
        speechSynth.speak(replyMsg.content, {
          lang: replyLang,
          id: replyMsg.id,
        });
      }
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) => (m.id === targetLocalId ? { ...m, status: "failed" } : m))
      );
      setErrorKey(mapClientErrorKey(err));
      setPendingRetry({
        localId: targetLocalId,
        message: text,
        language: lang,
        inputMethod,
      });
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (sending) return;

    if (speechRec.isListening || speechRec.isProcessing) {
      speechRec.abortListening();
    }

    const method = usedVoiceRef.current ? "voice" : "text";
    submitQuestionText(draft, { method });
  }

  function handleRetry() {
    if (!pendingRetry || sending) return;
    const { localId, message, language, inputMethod = "text" } = pendingRetry;
    setMessages((prev) =>
      prev.map((m) => (m.id === localId ? { ...m, status: "sending" } : m))
    );
    dispatchQuestion({
      text: message,
      lang: language,
      inputMethod,
      targetLocalId: localId,
    });
  }

  function handleSampleClick(promptText) {
    usedVoiceRef.current = false;
    setDraft(promptText);
    setErrorKey("");
  }

  function handleMicToggle() {
    if (sending) return;
    if (speechRec.isListening) {
      speechRec.stopListening();
      return;
    }
    if (speechRec.isProcessing) {
      return;
    }
    speechRec.clearError();
    speechRec.startListening();
  }

  function handleHelpTap() {
    const nextOpen = !showVoiceHelp;
    setShowVoiceHelp(nextOpen);
    if (nextOpen) {
      speechSynth.speak(t("voiceHelpSpoken"), {
        lang: uiLanguage,
        id: "voice-help-instruction",
      });
    } else if (speechSynth.speakingId === "voice-help-instruction") {
      speechSynth.stop();
    }
  }

  function handlePageInstructionsListen() {
    if (speechSynth.isSpeaking && speechSynth.speakingId === "page-instructions") {
      speechSynth.stop();
    } else {
      speechSynth.speak(`${t("aiPageTitle")}. ${t("aiWelcomeSubtitle")}`, {
        lang: uiLanguage,
        id: "page-instructions",
      });
    }
  }

  const speechErrorBannerKey = speechSynth.errorCode
    ? speechSynth.errorCode === "no_voice"
      ? getMissingVoiceKey(speechSynth.missingVoiceLang || aiLanguage)
      : speechSynth.errorCode === "unsupported"
        ? "voiceUnsupportedOutput"
        : "voiceSpeakFailed"
    : "";

  const isListening = speechRec.isListening;
  const isProcessingSpeech = speechRec.isProcessing;

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={() => navigate(dashboardPath)}
          className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-2xl border-2 border-green-300 bg-white px-4 py-2 text-base font-extrabold text-green-950 transition hover:bg-green-50"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>{t("backToDashboard")}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleNewChat}
            className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-2xl border-2 border-green-700 bg-green-50 px-3.5 py-2 text-sm font-extrabold text-green-950 transition hover:bg-green-100 sm:text-base"
          >
            <PlusCircle className="h-5 w-5" aria-hidden="true" />
            <span>{t("aiNewChat")}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowPastChats((prev) => !prev);
              setShowVoiceSettings(false);
              if (!showPastChats && isOnline) {
                refreshPastChats();
              }
            }}
            aria-expanded={showPastChats}
            className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-2xl border-2 border-slate-300 bg-white px-3.5 py-2 text-sm font-extrabold text-slate-900 transition hover:bg-slate-50 sm:text-base"
          >
            <History className="h-5 w-5" aria-hidden="true" />
            <span>{t("aiPastChats")}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowVoiceSettings((prev) => !prev);
              setShowPastChats(false);
            }}
            aria-expanded={showVoiceSettings}
            className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-2xl border-2 border-slate-300 bg-white px-3.5 py-2 text-sm font-extrabold text-slate-900 transition hover:bg-slate-50 sm:text-base"
          >
            <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
            <span>{t("voiceSettingsBtn")}</span>
          </button>
        </div>
      </div>

      {/* Header + Audio Instructions + AI Answer Language Selector */}
      <section className="rounded-3xl border-2 border-green-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-green-800 text-white">
              <Bot className="h-7 w-7" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-extrabold text-green-950">
                  {t("aiPageTitle")}
                </h1>
                <button
                  type="button"
                  onClick={handlePageInstructionsListen}
                  aria-label={t("voiceInstructionBtn")}
                  className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-green-300 bg-green-50 px-3 py-1 text-xs font-extrabold text-green-950 hover:bg-green-100 sm:text-sm"
                >
                  {speechSynth.isSpeaking &&
                  speechSynth.speakingId === "page-instructions" ? (
                    <>
                      <Square className="h-4 w-4" aria-hidden="true" />
                      <span>{t("voiceStopBtn")}</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-4 w-4" aria-hidden="true" />
                      <span>{t("voiceListenBtn")}</span>
                    </>
                  )}
                </button>
              </div>
              <p className="mt-1 text-sm font-semibold text-slate-700 sm:text-base">
                {t("aiPageSubtitle")}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-green-900">
              <Languages className="h-4 w-4" aria-hidden="true" />
              {t("aiSelectLanguage")}
            </span>
            <div
              role="group"
              aria-label={t("aiSelectLanguage")}
              className="flex items-center gap-1.5 rounded-2xl border-2 border-green-200 bg-green-50 p-1"
            >
              {LANG_OPTIONS.map((opt) => {
                const selected = aiLanguage === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => setAiLanguage(opt.code)}
                    aria-pressed={selected}
                    className={`min-h-10 cursor-pointer rounded-xl px-3.5 py-1.5 text-sm font-extrabold transition ${
                      selected
                        ? "bg-green-800 text-white shadow-sm"
                        : "text-green-950 hover:bg-green-100"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Voice Settings & Voice Check Panel */}
      {showVoiceSettings && (
        <section
          aria-label={t("voiceSettingsTitle")}
          className="space-y-5 rounded-3xl border-2 border-green-300 bg-white p-5 shadow-sm"
        >
          <h2 className="text-xl font-extrabold text-green-950">
            {t("voiceSettingsTitle")}
          </h2>

          {/* Toggles */}
          <div className="space-y-3">
            <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <input
                type="checkbox"
                checked={autoSendAfterSpeak}
                onChange={(e) => setAutoSendAfterSpeak(e.target.checked)}
                className="mt-1 h-5 w-5 accent-green-800"
              />
              <div>
                <span className="block text-base font-extrabold text-green-950">
                  {t("voiceAutoSendLabel")}
                </span>
                <span className="block text-sm font-semibold text-slate-600">
                  {t("voiceAutoSendHint")}
                </span>
              </div>
            </label>

            <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-base font-extrabold text-green-950">
                {t("voiceAutoReadGroupLabel")}
              </p>
              <div className="flex flex-wrap gap-4">
                <label className="flex cursor-pointer items-center gap-2.5 text-sm font-bold text-slate-900">
                  <input
                    type="checkbox"
                    checked={autoReadVoiceAnswers}
                    onChange={(e) => setAutoReadVoiceAnswers(e.target.checked)}
                    className="h-5 w-5 accent-green-800"
                  />
                  <span>{t("voiceAutoReadVoiceLabel")}</span>
                </label>

                <label className="flex cursor-pointer items-center gap-2.5 text-sm font-bold text-slate-900">
                  <input
                    type="checkbox"
                    checked={autoReadTypedAnswers}
                    onChange={(e) => setAutoReadTypedAnswers(e.target.checked)}
                    className="h-5 w-5 accent-green-800"
                  />
                  <span>{t("voiceAutoReadTypedLabel")}</span>
                </label>
              </div>
            </div>
          </div>

          {/* Voice Check Table (real detection only) */}
          <div className="space-y-2.5">
            <div>
              <h3 className="text-lg font-extrabold text-green-950">
                {t("voiceCheckTitle")}
              </h3>
              <p className="text-sm font-semibold text-slate-600">
                {t("voiceCheckSubtitle")}
              </p>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-green-200">
              <table className="w-full text-left text-sm sm:text-base">
                <thead className="bg-green-50 text-xs font-extrabold uppercase text-green-950 sm:text-sm">
                  <tr>
                    <th className="px-3.5 py-2.5">{t("voiceCheckLangCol")}</th>
                    <th className="px-3.5 py-2.5">{t("voiceCheckRecCol")}</th>
                    <th className="px-3.5 py-2.5">{t("voiceCheckOutCol")}</th>
                    <th className="px-3.5 py-2.5"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-green-100 bg-white">
                  {LANG_OPTIONS.map((opt) => {
                    const recYes = speechRec.isLanguageSupported(opt.code);
                    const outYes = speechSynth.hasVoiceForLanguage(opt.code);
                    const testId = `voice-test-${opt.code}`;
                    const isTestingThis =
                      speechSynth.isSpeaking && speechSynth.speakingId === testId;

                    return (
                      <tr key={opt.code}>
                        <td className="px-3.5 py-3 font-extrabold text-green-950">
                          {t(opt.nameKey)} ({opt.bcp47})
                        </td>
                        <td className="px-3.5 py-3">
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                              recYes
                                ? "bg-green-100 text-green-900"
                                : "bg-red-100 text-red-900"
                            }`}
                          >
                            {recYes ? t("voiceYes") : t("voiceNo")}
                          </span>
                        </td>
                        <td className="px-3.5 py-3">
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                              outYes
                                ? "bg-green-100 text-green-900"
                                : "bg-amber-100 text-amber-950"
                            }`}
                          >
                            {outYes ? t("voiceYes") : t("voiceNo")}
                          </span>
                        </td>
                        <td className="px-3.5 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              if (isTestingThis) {
                                speechSynth.stop();
                              } else {
                                speechSynth.speak(t(opt.sampleKey), {
                                  lang: opt.code,
                                  id: testId,
                                });
                              }
                            }}
                            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-green-300 bg-green-50 px-3 py-1.5 text-xs font-extrabold text-green-950 hover:bg-green-100 sm:text-sm"
                          >
                            {isTestingThis ? (
                              <>
                                <Square className="h-4 w-4" aria-hidden="true" />
                                <span>{t("voiceStopBtn")}</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="h-4 w-4" aria-hidden="true" />
                                <span>{t("voiceTestBtn")}</span>
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Offline Saved-Answers Mode Banner */}
      {savedFaqMode && (
        <div
          role="status"
          data-testid="faq-saved-mode-banner"
          className="flex items-start gap-3 rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-base font-bold text-amber-950"
        >
          <BookOpen className="mt-0.5 h-6 w-6 shrink-0 text-amber-800" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-extrabold">{t("faqSavedModeBanner")}</p>
            <p className="text-sm font-semibold text-amber-900">
              {t("faqVoiceOfflineNotice")}
            </p>
          </div>
        </div>
      )}

      {/* Speech Synthesis Warning (missing device voice / unsupported) */}
      {speechErrorBannerKey && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-base font-bold text-amber-950"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-800" aria-hidden="true" />
          <span>{t(speechErrorBannerKey)}</span>
        </div>
      )}

      {statusNotice && (
        <div
          role="status"
          className="rounded-2xl border-2 border-green-300 bg-green-50 px-4 py-3 text-base font-bold text-green-950"
        >
          {statusNotice}
        </div>
      )}

      {/* Past Chats Drawer */}
      {showPastChats && (
        <section
          aria-label={t("aiPastChats")}
          className="space-y-3 rounded-3xl border-2 border-slate-300 bg-white p-5 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-extrabold text-green-950">
              {t("aiPastChats")}
            </h2>
            <button
              type="button"
              onClick={handleNewChat}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-green-800 px-3.5 py-2 text-sm font-extrabold text-white hover:bg-green-900"
            >
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              <span>{t("aiNewChat")}</span>
            </button>
          </div>

          {loadingChats ? (
            <p className="py-4 text-base font-semibold text-slate-600">
              {t("aiLoadingChats")}
            </p>
          ) : conversations.length === 0 ? (
            <p className="py-4 text-base font-semibold text-slate-600">
              {t("aiNoPastChats")}
            </p>
          ) : (
            <ul className="space-y-2.5">
              {conversations.map((conv) => {
                const isActive = conv.conversationId === conversationId;
                const isConfirming = confirmDeleteId === conv.conversationId;
                return (
                  <li
                    key={conv.conversationId}
                    className={`rounded-2xl border-2 p-3 transition ${
                      isActive
                        ? "border-green-700 bg-green-50"
                        : "border-slate-200 bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => handleOpenConversation(conv.conversationId)}
                        className="min-w-0 flex-1 cursor-pointer text-left"
                      >
                        <p className="truncate text-base font-extrabold text-green-950">
                          {conv.title || t("aiPageTitle")}
                        </p>
                        <p className="mt-0.5 text-xs font-bold text-slate-600">
                          {formatDateShort(conv.lastUpdated)}
                        </p>
                      </button>

                      <button
                        type="button"
                        aria-label={t("aiDeleteChat")}
                        onClick={() =>
                          setConfirmDeleteId(
                            isConfirming ? null : conv.conversationId
                          )
                        }
                        className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-red-200 bg-white text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-5 w-5" aria-hidden="true" />
                      </button>
                    </div>

                    {isConfirming && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3">
                        <p className="text-sm font-bold text-red-900">
                          {t("aiDeleteChatConfirm")}
                        </p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-10 cursor-pointer rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-extrabold text-slate-800"
                          >
                            {t("cancel")}
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === conv.conversationId}
                            onClick={() => handleDeleteConversation(conv.conversationId)}
                            className="min-h-10 cursor-pointer rounded-xl bg-red-700 px-3.5 py-1.5 text-sm font-extrabold text-white hover:bg-red-800 disabled:opacity-60"
                          >
                            {t("aiDeleteChat")}
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* Main Chat OR Offline Saved-Answers Container */}
      <section className="flex flex-col rounded-3xl border-2 border-green-200 bg-white shadow-sm">
        <div className="min-h-80 max-h-[62vh] space-y-4 overflow-y-auto p-4 sm:p-6">
          {savedFaqMode ? (
            <div className="space-y-5" data-testid="offline-faq-panel">
              {/* Saved search results when user submitted an offline question */}
              {faqSearchedQuery && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-extrabold text-green-950">
                      “{faqSearchedQuery}”
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setFaqSearchedQuery("");
                        setFaqResults([]);
                      }}
                      className="min-h-9 cursor-pointer rounded-xl border border-slate-300 bg-slate-50 px-3 py-1 text-xs font-extrabold text-slate-800 hover:bg-slate-100"
                    >
                      {t("clearBtn") || "×"}
                    </button>
                  </div>

                  {faqResults.length === 0 ? (
                    <div
                      data-testid="faq-no-match"
                      className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-amber-950"
                    >
                      <p className="text-base font-extrabold">{t("faqNoMatchTitle")}</p>
                      <p className="mt-1 text-sm font-semibold text-amber-900">
                        {t("faqNoMatchBody")}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3" data-testid="faq-search-results">
                      {faqResults.map((entry) => {
                        const isEntrySpeaking =
                          speechSynth.isSpeaking &&
                          speechSynth.speakingId === `faq-${entry.id}`;
                        return (
                          <article
                            key={entry.id}
                            className="space-y-3 rounded-2xl border-2 border-amber-300 bg-amber-50/40 p-4 text-slate-900"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-950">
                                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                                {t("faqModeBadge")}
                              </span>
                              <span className="text-xs font-bold text-slate-600">
                                {t(`faqCat_${entry.category}`)}
                              </span>
                            </div>
                            <h3 className="text-lg font-extrabold text-green-950">
                              {entry.question}
                            </h3>
                            <SafeMessageText text={entry.answer} />
                            {entry.safetyNote && (
                              <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-white p-3 text-sm font-bold text-amber-950">
                                <ShieldAlert
                                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-800"
                                  aria-hidden="true"
                                />
                                <div>
                                  <span className="font-extrabold">
                                    {t("faqSafetyHeader")}:{" "}
                                  </span>
                                  <span>{entry.safetyNote}</span>
                                </div>
                              </div>
                            )}
                            <p className="text-xs font-bold text-slate-700">
                              {t("faqSourceDisclaimer")}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() =>
                                  speechSynth.speak(
                                    `${entry.question}. ${entry.answer} ${entry.safetyNote || ""}`,
                                    { lang: aiLanguage, id: `faq-${entry.id}` }
                                  )
                                }
                                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-green-400 bg-white px-3.5 py-1.5 text-sm font-extrabold text-green-950 hover:bg-green-100"
                              >
                                <Volume2 className="h-4 w-4" aria-hidden="true" />
                                <span>{t("voiceListenBtn")}</span>
                              </button>
                              {isEntrySpeaking && (
                                <button
                                  type="button"
                                  onClick={() => speechSynth.stop()}
                                  className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-red-700 px-3.5 py-1.5 text-sm font-extrabold text-white hover:bg-red-800"
                                >
                                  <Square className="h-4 w-4" aria-hidden="true" />
                                  <span>{t("voiceStopBtn")}</span>
                                </button>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Selected topic detail card when user taps a common question */}
              {selectedFaqEntry && (
                <article
                  data-testid="faq-selected-entry"
                  className="space-y-3 rounded-2xl border-2 border-green-400 bg-green-50/70 p-4 text-slate-900"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-950">
                      <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      {t("faqModeBadge")}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        speechSynth.stop();
                        setSelectedFaqEntry(null);
                      }}
                      className="min-h-9 cursor-pointer rounded-xl border border-slate-300 bg-white px-3 py-1 text-xs font-extrabold text-slate-800 hover:bg-slate-100"
                    >
                      {t("backToDashboard") ? "×" : "×"}
                    </button>
                  </div>
                  <h3 className="text-lg font-extrabold text-green-950">
                    {selectedFaqEntry.question}
                  </h3>
                  <SafeMessageText text={selectedFaqEntry.answer} />
                  {selectedFaqEntry.safetyNote && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-white p-3 text-sm font-bold text-amber-950">
                      <ShieldAlert
                        className="mt-0.5 h-4 w-4 shrink-0 text-amber-800"
                        aria-hidden="true"
                      />
                      <div>
                        <span className="font-extrabold">{t("faqSafetyHeader")}: </span>
                        <span>{selectedFaqEntry.safetyNote}</span>
                      </div>
                    </div>
                  )}
                  <p className="text-xs font-bold text-slate-700">
                    {t("faqSourceDisclaimer")}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        speechSynth.speak(
                          `${selectedFaqEntry.question}. ${selectedFaqEntry.answer} ${selectedFaqEntry.safetyNote || ""}`,
                          { lang: aiLanguage, id: `faq-${selectedFaqEntry.id}` }
                        )
                      }
                      className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-green-400 bg-white px-3.5 py-1.5 text-sm font-extrabold text-green-950 hover:bg-green-100"
                    >
                      <Volume2 className="h-4 w-4" aria-hidden="true" />
                      <span>{t("voiceListenBtn")}</span>
                    </button>
                    {speechSynth.isSpeaking &&
                      speechSynth.speakingId === `faq-${selectedFaqEntry.id}` && (
                        <button
                          type="button"
                          onClick={() => speechSynth.stop()}
                          className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-red-700 px-3.5 py-1.5 text-sm font-extrabold text-white hover:bg-red-800"
                        >
                          <Square className="h-4 w-4" aria-hidden="true" />
                          <span>{t("voiceStopBtn")}</span>
                        </button>
                      )}
                  </div>
                </article>
              )}

              {/* Common questions by category (no typing needed) */}
              <div className="space-y-3">
                <h2 className="text-lg font-extrabold text-green-950">
                  {t("faqCommonQuestionsHeading")}
                </h2>
                <div className="flex flex-wrap gap-2">
                  {FAQ_CATEGORIES.map((cat) => {
                    const activeCat = faqCategory === cat;
                    const label =
                      cat === "all"
                        ? t("faqAllCategoriesLabel")
                        : t(`faqCat_${cat}`);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setFaqCategory(cat)}
                        aria-pressed={activeCat}
                        className={`min-h-10 cursor-pointer rounded-xl border-2 px-3 py-1.5 text-sm font-extrabold transition ${
                          activeCat
                            ? "border-green-800 bg-green-800 text-white"
                            : "border-green-200 bg-green-50 text-green-950 hover:bg-green-100"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                {loadingFaq ? (
                  <p className="py-4 text-sm font-bold text-slate-600">
                    {t("loadingText")}
                  </p>
                ) : (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {faqEntries
                      .filter(
                        (entry) =>
                          faqCategory === "all" || entry.category === faqCategory
                      )
                      .map((entry) => (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() => {
                            speechSynth.stop();
                            setSelectedFaqEntry(entry);
                          }}
                          className="min-h-12 cursor-pointer rounded-2xl border-2 border-green-200 bg-green-50/60 p-3.5 text-left text-sm font-bold text-green-950 transition hover:border-green-600 hover:bg-green-100"
                        >
                          <span className="block text-xs font-extrabold uppercase tracking-wide text-green-800">
                            {t(`faqCat_${entry.category}`)}
                          </span>
                          <span className="mt-1 block">{entry.question}</span>
                        </button>
                      ))}
                  </div>
                )}
              </div>
            </div>
          ) : loadingConversation ? (
            <div className="flex items-center justify-center gap-2 py-12 text-base font-bold text-green-900">
              <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
              <span>{t("aiLoadingMessages")}</span>
            </div>
          ) : messages.length === 0 ? (
            <div className="space-y-5 py-6 text-center sm:px-6">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-green-100 text-green-800">
                <Bot className="h-9 w-9" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-green-950">
                  {t("aiWelcomeTitle")}
                </h2>
                <p className="mx-auto mt-2 max-w-xl text-base leading-relaxed text-slate-700">
                  {t("aiWelcomeSubtitle")}
                </p>
              </div>

              <div className="space-y-2.5 text-left">
                <p className="text-sm font-extrabold uppercase tracking-wide text-green-900">
                  {t("aiSampleLabel")}
                </p>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  {[
                    t("aiSamplePrompt1"),
                    t("aiSamplePrompt2"),
                    t("aiSamplePrompt3"),
                  ].map((sample, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => handleSampleClick(sample)}
                      className="min-h-12 cursor-pointer rounded-2xl border-2 border-green-200 bg-green-50 p-3.5 text-left text-sm font-bold text-green-950 transition hover:border-green-600 hover:bg-green-100"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === "user";
              const isFailed = msg.status === "failed";
              const isThisSpeaking =
                !isUser &&
                speechSynth.isSpeaking &&
                speechSynth.speakingId === msg.id;

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[92%] rounded-3xl px-4 py-3.5 sm:max-w-[82%] ${
                      isUser
                        ? isFailed
                          ? "border-2 border-red-400 bg-red-50 text-red-950"
                          : "bg-green-800 text-white"
                        : "border-2 border-green-200 bg-green-50 text-slate-900"
                    }`}
                  >
                    <SafeMessageText text={msg.content} />
                    <div
                      className={`mt-2 flex flex-wrap items-center gap-2 text-xs font-bold ${
                        isUser
                          ? isFailed
                            ? "text-red-700"
                            : "text-green-100"
                          : "text-slate-600"
                      }`}
                    >
                      <span>{formatTime(msg.createdAt)}</span>
                      {isUser && msg.inputMethod === "voice" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-green-900/70 px-2 py-0.5 text-white">
                          <Mic className="h-3 w-3" aria-hidden="true" />
                          {t("voiceMethodBadge")}
                        </span>
                      )}
                      {isFailed && (
                        <span className="rounded-full bg-red-200 px-2 py-0.5 text-red-900">
                          {t("aiNotSentBadge")}
                        </span>
                      )}
                    </div>

                    {!isUser && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-green-200 pt-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            speechSynth.speak(msg.content, {
                              lang: msg.language || aiLanguage,
                              id: msg.id,
                            })
                          }
                          className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-green-400 bg-white px-3.5 py-1.5 text-sm font-extrabold text-green-950 hover:bg-green-100"
                        >
                          <Volume2 className="h-4 w-4" aria-hidden="true" />
                          <span>{t("voiceListenBtn")}</span>
                        </button>

                        {isThisSpeaking && (
                          <>
                            <button
                              type="button"
                              onClick={() => speechSynth.stop()}
                              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-red-700 px-3.5 py-1.5 text-sm font-extrabold text-white hover:bg-red-800"
                            >
                              <Square className="h-4 w-4" aria-hidden="true" />
                              <span>{t("voiceStopBtn")}</span>
                            </button>
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-green-200 px-3 py-1 text-xs font-extrabold text-green-950 motion-safe:animate-pulse motion-reduce:animate-none">
                              {t("voiceSpeaking")}
                            </span>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {!isUser && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 px-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-extrabold text-green-950">
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                        {t("faqLiveAiBadge")}
                      </span>
                      <p className="text-xs font-bold text-slate-600">
                        {t("aiDisclaimer")}
                      </p>
                    </div>
                  )}
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex items-start">
              <div className="inline-flex items-center gap-2.5 rounded-3xl border-2 border-green-200 bg-green-50 px-5 py-3.5 text-base font-extrabold text-green-950">
                <Loader2 className="h-5 w-5 animate-spin text-green-800" aria-hidden="true" />
                <span>{t("aiThinking")}</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Speech Recognition Honest Error Banner */}
        {speechRec.status === "error" && speechRec.errorCode && (
          <div
            role="alert"
            className="mx-4 mb-3 flex items-start gap-2.5 rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-base font-bold text-amber-950 sm:mx-6"
          >
            <MicOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-800" aria-hidden="true" />
            <div className="space-y-1">
              <p>{t(getRecognitionErrorKey(speechRec.errorCode))}</p>
              {(speechRec.errorCode === "offline" ||
                speechRec.errorCode === "network") && (
                <p className="text-sm font-semibold text-amber-900">
                  {t("faqVoiceOfflineNotice")}
                </p>
              )}
            </div>
          </div>
        )}

        {/* API / Network Honest Error Banner + Try Again */}
        {errorKey && (
          <div
            role="alert"
            className="mx-4 mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-red-300 bg-red-50 p-4 text-base font-bold text-red-950 sm:mx-6"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
              <span>{t(errorKey)}</span>
            </div>
            {pendingRetry && (
              <button
                type="button"
                disabled={sending}
                onClick={handleRetry}
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-red-700 px-4 py-2 text-sm font-extrabold text-white hover:bg-red-800 disabled:opacity-60"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>{t("aiTryAgain")}</span>
              </button>
            )}
          </div>
        )}

        {/* Composer + Large 72px+ Voice Microphone Area */}
        <form
          onSubmit={handleSubmit}
          className="space-y-4 border-t-2 border-green-100 bg-green-50/60 p-4 sm:p-5"
        >
          {/* Voice Input Controls Row */}
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-green-200 bg-white p-3 sm:flex-row sm:justify-between">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleMicToggle}
                disabled={sending}
                aria-label={
                  isListening
                    ? t("voiceListening")
                    : isProcessingSpeech
                      ? t("voiceProcessing")
                      : t("voiceTapToSpeak")
                }
                aria-pressed={isListening}
                className={`relative inline-flex h-[72px] w-[72px] shrink-0 cursor-pointer items-center justify-center rounded-full border-4 shadow-md transition focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-green-950 disabled:cursor-not-allowed disabled:opacity-60 ${
                  isListening
                    ? "border-red-300 bg-red-700 text-white motion-safe:animate-pulse motion-reduce:animate-none"
                    : isProcessingSpeech
                      ? "border-green-300 bg-green-700 text-white"
                      : "border-green-200 bg-green-800 text-white hover:bg-green-900"
                }`}
              >
                {isProcessingSpeech ? (
                  <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
                ) : (
                  <Mic className="h-9 w-9" aria-hidden="true" />
                )}
              </button>

              <div>
                <p className="text-base font-extrabold text-green-950 sm:text-lg">
                  {isListening
                    ? t("voiceListening")
                    : isProcessingSpeech
                      ? t("voiceProcessing")
                      : t("voiceTapToSpeak")}
                </p>
                <p className="text-xs font-bold text-slate-600 sm:text-sm">
                  {isListening
                    ? t("voiceTapToStop")
                    : LANG_OPTIONS.find((o) => o.code === aiLanguage)?.label}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleHelpTap}
              aria-expanded={showVoiceHelp}
              aria-label={t("voiceHelpIconLabel")}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-green-300 bg-green-50 px-3.5 py-2 text-sm font-extrabold text-green-950 hover:bg-green-100"
            >
              <HelpCircle className="h-5 w-5" aria-hidden="true" />
              <span>{t("voiceHelpIconLabel")}</span>
            </button>
          </div>

          {showVoiceHelp && (
            <div className="rounded-2xl border border-green-300 bg-green-50 p-3.5 text-sm font-semibold text-green-950">
              <p className="font-extrabold">{t("voiceHelpTitle")}</p>
              <p className="mt-1 leading-relaxed">{t("voiceHelpSpoken")}</p>
            </div>
          )}

          {/* Text Input & Send Row */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label htmlFor="ai-question-input" className="sr-only">
                {t("aiInputPlaceholder")}
              </label>
              <textarea
                id="ai-question-input"
                rows={2}
                maxLength={MAX_LENGTH}
                value={draft}
                disabled={sending}
                onChange={(e) => {
                  const val = e.target.value;
                  setDraft(val);
                  if (!val.trim()) {
                    usedVoiceRef.current = false;
                  }
                  if (errorKey === "aiErrValidation" || errorKey === "aiErrTooLong") {
                    setErrorKey("");
                  }
                }}
                placeholder={
                  savedFaqMode
                    ? t("faqSearchPlaceholder")
                    : t("aiInputPlaceholder")
                }
                className="w-full resize-y rounded-2xl border-2 border-green-300 bg-white px-4 py-3 text-base font-semibold text-slate-900 placeholder:text-slate-500 focus:border-green-700 focus:outline-none disabled:bg-slate-100"
              />
              <div className="mt-1 flex justify-end text-xs font-bold text-slate-600">
                {t("aiCharCount").replace("{count}", String(draft.length))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pb-4">
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="inline-flex min-h-14 min-w-36 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-green-800 px-6 py-3 text-lg font-extrabold text-white shadow-md transition hover:bg-green-900 disabled:cursor-not-allowed disabled:bg-slate-400"
              >
                <Send className="h-5 w-5" aria-hidden="true" />
                <span>
                  {sending
                    ? t("aiThinking")
                    : savedFaqMode
                      ? t("faqSearchButton")
                      : t("aiSendButton")}
                </span>
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}
