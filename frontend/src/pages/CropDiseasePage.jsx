import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Eye,
  History,
  Image as ImageIcon,
  ImageOff,
  Languages,
  Leaf,
  Loader2,
  RefreshCw,
  ScanSearch,
  ShieldAlert,
  Square,
  Sun,
  Trash2,
  Upload,
  Volume2,
  WifiOff,
  ZoomIn,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useConnection } from "../context/ConnectionContext";
import { useTranslation } from "../hooks/useTranslation";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import { listMyCrops } from "../services/farmService";
import {
  CONFIDENCE_META,
  SEVERITY_META,
  analyzeCropDisease,
  deleteDiseaseReport,
  fetchAuthorizedDiseaseImageUrl,
  getDiseaseReport,
  listDiseaseHistory,
} from "../services/diseaseService";
import {
  compressImageFile,
  formatBytes,
  isSupportedImageFile,
} from "../utils/imageCompressor";
import { BigButton } from "../components/BigButton";

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB
const LANG_OPTIONS = [
  { code: "te", label: "తెలుగు" },
  { code: "hi", label: "हिंदी" },
  { code: "en", label: "English" },
];

function AuthorizedDiseaseImage({ reportId, alt, className = "" }) {
  const [srcUrl, setSrcUrl] = useState(null);

  useEffect(() => {
    let active = true;
    let createdUrl = null;
    fetchAuthorizedDiseaseImageUrl(reportId).then((url) => {
      if (!active) {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      createdUrl = url;
      setSrcUrl(url);
    });
    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [reportId]);

  if (!srcUrl) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-green-50 text-green-700">
        <ImageOff className="h-7 w-7" aria-hidden="true" />
      </div>
    );
  }

  return <img src={srcUrl} alt={alt} className={className} loading="lazy" />;
}

function mapDiseaseErrorKey(err) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return "diseaseErrOffline";
  }
  const code = err?.data?.errorCode;
  if (code === "FILE_TOO_LARGE") return "diseaseErrTooLarge";
  if (code === "INVALID_FILE") return "diseaseErrWrongType";
  if (code === "AI_MISSING_KEY" || code === "AI_INVALID_KEY") {
    return "diseaseErrNotConfigured";
  }
  if (
    code === "RATE_LIMIT" ||
    code === "AI_QUOTA_EXCEEDED" ||
    err?.status === 429
  ) {
    return "diseaseErrRateLimit";
  }
  if (code === "AI_TIMEOUT" || err?.status === 504) return "diseaseErrTimeout";
  if (code === "AI_INVALID_OUTPUT" || code === "AI_EMPTY_RESPONSE") {
    return "diseaseErrInvalidOutput";
  }
  if (
    code === "AI_NETWORK_ERROR" ||
    err?.isNetworkError ||
    err?.name === "TypeError"
  ) {
    return "diseaseErrOffline";
  }
  return "diseaseErrGeneric";
}

function formatReportDate(value, language) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const locale = language === "te" ? "te-IN" : language === "hi" ? "hi-IN" : "en-IN";
  return d.toLocaleDateString(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function CropDiseasePage() {
  const { user } = useAuth();
  const { status: connectionStatus } = useConnection();
  const { t, language: uiLanguage } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const speechSynth = useSpeechSynthesis();

  const initialHistoryTab = location.pathname.endsWith("/history");
  const [tab, setTab] = useState(initialHistoryTab ? "history" : "scan");
  const [scanLanguage, setScanLanguage] = useState(
    () => user?.preferredLanguage || uiLanguage || "en"
  );

  // Farmer's crops for optional dropdown
  const [myCrops, setMyCrops] = useState([]);
  const [cropSelection, setCropSelection] = useState("");
  const [otherCropText, setOtherCropText] = useState("");

  // Selected & compressed image
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [compressionInfo, setCompressionInfo] = useState("");
  const [compressing, setCompressing] = useState(false);

  // Analyze & result state
  const [analyzing, setAnalyzing] = useState(false);
  const [errorKey, setErrorKey] = useState("");
  const [activeReport, setActiveReport] = useState(null);

  // History state
  const [historyReports, setHistoryReports] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotalPages, setHistoryTotalPages] = useState(1);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  const isOffline =
    connectionStatus === "offline" ||
    (typeof navigator !== "undefined" && navigator.onLine === false);

  useEffect(() => {
    setTab(location.pathname.endsWith("/history") ? "history" : "scan");
  }, [location.pathname]);

  useEffect(() => {
    let active = true;
    listMyCrops()
      .then((crops) => {
        if (active && Array.isArray(crops)) {
          setMyCrops(crops);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      speechSynth.stop();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  async function loadHistory(page = 1) {
    setLoadingHistory(true);
    try {
      const data = await listDiseaseHistory({ page, limit: 10 });
      setHistoryReports(data.reports || []);
      setHistoryPage(data.pagination?.page || 1);
      setHistoryTotalPages(data.pagination?.totalPages || 1);
    } catch (err) {
      setErrorKey(mapDiseaseErrorKey(err));
    } finally {
      setLoadingHistory(false);
    }
  }

  useEffect(() => {
    if (tab === "history") {
      loadHistory(1);
    }
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handlePickedFile(rawFile) {
    if (!rawFile) return;
    setErrorKey("");
    setCompressionInfo("");

    if (!isSupportedImageFile(rawFile)) {
      setErrorKey("diseaseErrWrongType");
      return;
    }

    setCompressing(true);
    try {
      const { file: compressed, originalSize, compressedSize } =
        await compressImageFile(rawFile, { maxDimension: 1280, quality: 0.78 });

      if (compressed.size > MAX_UPLOAD_BYTES) {
        setErrorKey("diseaseErrTooLarge");
        return;
      }

      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
      setSelectedFile(compressed);
      setPreviewUrl(URL.createObjectURL(compressed));
      setCompressionInfo(
        `${formatBytes(originalSize)} → ${formatBytes(compressedSize)}`
      );
    } catch {
      setErrorKey("diseaseErrWrongType");
    } finally {
      setCompressing(false);
    }
  }

  function clearSelectedPhoto() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl("");
    setCompressionInfo("");
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  }

  async function handleAnalyze() {
    setErrorKey("");
    speechSynth.stop();

    if (isOffline) {
      setErrorKey("diseaseErrOffline");
      return;
    }
    if (!selectedFile) {
      setErrorKey("diseaseErrNoPhoto");
      return;
    }

    const chosenCropName =
      cropSelection === "__other__" ? otherCropText.trim() : cropSelection;

    setAnalyzing(true);
    try {
      const data = await analyzeCropDisease({
        file: selectedFile,
        cropName: chosenCropName,
        language: scanLanguage,
      });
      setActiveReport(data.report || null);
      clearSelectedPhoto();
    } catch (err) {
      setErrorKey(mapDiseaseErrorKey(err));
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleOpenReport(id) {
    speechSynth.stop();
    setErrorKey("");
    try {
      const data = await getDiseaseReport(id);
      if (data.report) {
        setActiveReport(data.report);
        setTab("scan");
      }
    } catch (err) {
      setErrorKey(mapDiseaseErrorKey(err));
    }
  }

  async function handleDeleteReport(id) {
    setDeletingId(id);
    setErrorKey("");
    try {
      await deleteDiseaseReport(id);
      setHistoryReports((prev) => prev.filter((r) => r.id !== id));
      if (activeReport?.id === id) {
        setActiveReport(null);
      }
      setConfirmDeleteId(null);
    } catch (err) {
      setErrorKey(mapDiseaseErrorKey(err));
    } finally {
      setDeletingId(null);
    }
  }

  function buildSpeechText(report) {
    if (!report) return "";
    if (report.needsMoreImages) {
      return `${report.moreImagesReason}. ${t("diseaseDisclaimer")}`;
    }
    const headline = report.isHealthy
      ? `${report.cropName}. ${t("diseaseLooksHealthy")}`
      : `${report.cropName}. ${t("diseasePossibleLabel")}: ${report.diseaseName}`;
    const sevLabel = t(
      (SEVERITY_META[report.severity] || SEVERITY_META.unknown).labelKey
    );
    const parts = [
      headline,
      `${t("diseaseSeverityLabel")}: ${sevLabel}`,
      report.symptoms?.length
        ? `${t("diseaseSymptomsHeading")}: ${report.symptoms.join(". ")}`
        : "",
      report.treatment?.length
        ? `${t("diseaseTreatmentHeading")}: ${report.treatment.join(". ")}`
        : "",
      report.prevention?.length
        ? `${t("diseasePreventionHeading")}: ${report.prevention.join(". ")}`
        : "",
      report.expertAdvice
        ? `${t("diseaseExpertHeading")}: ${report.expertAdvice}`
        : "",
      t("diseaseDisclaimer"),
    ];
    return parts.filter(Boolean).join(". ");
  }

  const speechErrorBannerKey = speechSynth.errorCode
    ? speechSynth.errorCode === "no_voice"
      ? speechSynth.missingVoiceLang === "te"
        ? "voiceMissingTe"
        : speechSynth.missingVoiceLang === "hi"
          ? "voiceMissingHi"
          : "voiceMissingEn"
      : speechSynth.errorCode === "unsupported"
        ? "voiceUnsupportedOutput"
        : "voiceSpeakFailed"
    : "";

  const uniqueCropNames = Array.from(
    new Set(myCrops.map((c) => c.cropName).filter(Boolean))
  );

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BigButton
          variant="secondary"
          icon={ArrowLeft}
          onClick={() => navigate("/farmer/dashboard")}
        >
          {t("backToDashboard")}
        </BigButton>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setTab("scan");
              navigate("/farmer/disease-detection");
            }}
            className={`inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-2xl border-2 px-4 py-2 text-base font-extrabold transition ${
              tab === "scan"
                ? "border-green-800 bg-green-800 text-white"
                : "border-green-300 bg-white text-green-950"
            }`}
          >
            <ScanSearch className="h-5 w-5" aria-hidden="true" />
            <span>{t("diseaseScanTab")}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setTab("history");
              navigate("/farmer/disease-detection/history");
            }}
            className={`inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-2xl border-2 px-4 py-2 text-base font-extrabold transition ${
              tab === "history"
                ? "border-green-800 bg-green-800 text-white"
                : "border-green-300 bg-white text-green-950"
            }`}
          >
            <History className="h-5 w-5" aria-hidden="true" />
            <span>{t("diseaseHistoryTab")}</span>
          </button>
        </div>
      </div>

      {/* Header */}
      <section className="rounded-3xl border-2 border-green-300 bg-green-50 p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-green-800 text-white">
              <ScanSearch className="h-8 w-8" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-green-950 sm:text-3xl">
                {t("diseasePageTitle")}
              </h1>
              <p className="mt-1 text-base font-medium text-slate-800">
                {t("diseasePageSubtitle")}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-green-900">
              <Languages className="h-4 w-4" aria-hidden="true" />
              {t("aiSelectLanguage")}
            </span>
            <div className="flex gap-1.5 rounded-2xl border-2 border-green-200 bg-white p-1">
              {LANG_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setScanLanguage(opt.code)}
                  className={`min-h-10 cursor-pointer rounded-xl px-3.5 py-1.5 text-sm font-extrabold transition ${
                    scanLanguage === opt.code
                      ? "bg-green-800 text-white"
                      : "text-green-950 hover:bg-green-50"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {isOffline && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-base font-bold text-amber-950"
        >
          <WifiOff className="h-6 w-6 shrink-0 text-amber-800" aria-hidden="true" />
          <span>{t("diseaseErrOffline")}</span>
        </div>
      )}

      {speechErrorBannerKey && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-base font-bold text-amber-950"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-800" aria-hidden="true" />
          <span>{t(speechErrorBannerKey)}</span>
        </div>
      )}

      {errorKey && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-red-300 bg-red-50 p-4 text-base font-bold text-red-950"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
            <span>{t(errorKey)}</span>
          </div>
          {selectedFile && !analyzing && !isOffline && (
            <button
              type="button"
              onClick={handleAnalyze}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-red-700 px-4 py-2 text-sm font-extrabold text-white hover:bg-red-800"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>{t("aiTryAgain")}</span>
            </button>
          )}
        </div>
      )}

      {tab === "scan" && (
        <div className="space-y-6">
          {/* Upload + Photo Tips Section */}
          <section className="space-y-5 rounded-3xl border-2 border-green-200 bg-white p-6">
            {/* Simple 4 Photo Tips */}
            <div className="space-y-2.5">
              <h2 className="text-lg font-extrabold text-green-950">
                {t("diseaseTipsTitle")}
              </h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { icon: Leaf, labelKey: "diseaseTipOneLeaf" },
                  { icon: ZoomIn, labelKey: "diseaseTipCloseUp" },
                  { icon: Sun, labelKey: "diseaseTipDaylight" },
                  { icon: ImageIcon, labelKey: "diseaseTipWholePlant" },
                ].map((tip) => {
                  const TipIcon = tip.icon;
                  return (
                    <div
                      key={tip.labelKey}
                      className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-green-200 bg-green-50 p-3 text-center"
                    >
                      <TipIcon className="h-6 w-6 text-green-800" aria-hidden="true" />
                      <span className="text-xs font-extrabold text-green-950 sm:text-sm">
                        {t(tip.labelKey)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Optional Crop Picker */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("diseaseCropOptionalLabel")}
                </label>
                <select
                  value={cropSelection}
                  onChange={(e) => setCropSelection(e.target.value)}
                  className="mt-1.5 min-h-12 w-full rounded-2xl border-2 border-green-300 bg-white px-4 py-2.5 text-base font-medium text-slate-900 focus:border-green-700 focus:outline-none"
                >
                  <option value="">{t("diseaseCropNotSureOption")}</option>
                  {uniqueCropNames.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="__other__">{t("diseaseCropOtherOption")}</option>
                </select>
              </div>

              {cropSelection === "__other__" && (
                <div>
                  <label className="block text-base font-bold text-green-950">
                    {t("diseaseCropOtherInputLabel")}
                  </label>
                  <input
                    type="text"
                    value={otherCropText}
                    onChange={(e) => setOtherCropText(e.target.value)}
                    placeholder={t("diseaseCropOtherPlaceholder")}
                    className="mt-1.5 min-h-12 w-full rounded-2xl border-2 border-green-300 bg-white px-4 py-2.5 text-base font-medium text-slate-900 focus:border-green-700 focus:outline-none"
                  />
                </div>
              )}
            </div>

            {/* Hidden File + Camera Inputs */}
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              onChange={(e) => handlePickedFile(e.target.files?.[0])}
              className="hidden"
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => handlePickedFile(e.target.files?.[0])}
              className="hidden"
            />

            {/* Camera & Gallery Pick Buttons */}
            <div className="flex flex-wrap gap-3">
              <BigButton
                type="button"
                icon={Camera}
                onClick={() => cameraInputRef.current?.click()}
                disabled={compressing || analyzing}
              >
                {t("diseaseTakePhotoBtn")}
              </BigButton>
              <BigButton
                type="button"
                variant="secondary"
                icon={Upload}
                onClick={() => fileInputRef.current?.click()}
                disabled={compressing || analyzing}
              >
                {t("diseaseChoosePhotoBtn")}
              </BigButton>
            </div>

            {compressing && (
              <p className="text-sm font-bold text-green-900">
                {t("diseaseCompressingText")}
              </p>
            )}

            {/* Image Preview + Remove */}
            {previewUrl && (
              <div className="space-y-3 rounded-2xl border-2 border-green-300 bg-green-50 p-4">
                <div className="relative overflow-hidden rounded-2xl border border-green-200 bg-white">
                  <img
                    src={previewUrl}
                    alt={t("diseasePreviewAlt")}
                    className="max-h-72 w-full object-contain"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {compressionInfo && (
                    <span className="text-xs font-bold text-slate-700">
                      {compressionInfo}
                    </span>
                  )}
                  <BigButton
                    type="button"
                    variant="subtle"
                    icon={Trash2}
                    onClick={clearSelectedPhoto}
                    disabled={analyzing}
                  >
                    {t("diseaseRemovePhotoBtn")}
                  </BigButton>
                </div>
              </div>
            )}

            {/* Privacy Note */}
            <p className="rounded-2xl border border-green-200 bg-green-50/70 px-4 py-3 text-sm font-semibold text-slate-800">
              {t("diseasePrivacyNote")}
            </p>

            {/* Analyze Button */}
            <BigButton
              type="button"
              icon={analyzing ? Loader2 : ScanSearch}
              onClick={handleAnalyze}
              disabled={!selectedFile || analyzing || compressing || isOffline}
              fullWidth
            >
              {analyzing ? t("diseaseAnalyzingBtn") : t("diseaseAnalyzeBtn")}
            </BigButton>
          </section>

          {/* Active Results Card */}
          {activeReport && (
            <section
              data-testid="disease-result-card"
              className="space-y-5 rounded-3xl border-2 border-green-400 bg-white p-6 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-green-100 pb-4">
                <div>
                  <h2 className="text-2xl font-extrabold text-green-950">
                    {t("diseaseResultHeading")}
                  </h2>
                  <p className="mt-0.5 text-sm font-bold text-slate-700">
                    {activeReport.cropName}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        speechSynth.isSpeaking &&
                        speechSynth.speakingId === `disease-${activeReport.id}`
                      ) {
                        speechSynth.stop();
                      } else {
                        speechSynth.speak(buildSpeechText(activeReport), {
                          lang: activeReport.language || scanLanguage,
                          id: `disease-${activeReport.id}`,
                        });
                      }
                    }}
                    className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-2xl border-2 border-green-400 bg-green-50 px-4 py-2 text-sm font-extrabold text-green-950 hover:bg-green-100"
                  >
                    {speechSynth.isSpeaking &&
                    speechSynth.speakingId === `disease-${activeReport.id}` ? (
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
              </div>

              <div className="grid gap-5 sm:grid-cols-[220px_1fr]">
                <div className="h-52 overflow-hidden rounded-2xl border-2 border-green-200 bg-green-50">
                  <AuthorizedDiseaseImage
                    reportId={activeReport.id}
                    alt={activeReport.cropName}
                    className="h-full w-full object-cover"
                  />
                </div>

                <div className="space-y-3">
                  {activeReport.needsMoreImages ? (
                    <div className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-amber-950">
                      <p className="text-lg font-extrabold">
                        {t("diseaseNeedsClearerPhotoTitle")}
                      </p>
                      <p className="mt-1 text-base font-semibold">
                        {activeReport.moreImagesReason}
                      </p>
                    </div>
                  ) : activeReport.isHealthy ? (
                    <div className="flex items-center gap-2 rounded-2xl border-2 border-green-400 bg-green-50 p-4 text-green-950">
                      <CheckCircle2
                        className="h-6 w-6 shrink-0 text-green-700"
                        aria-hidden="true"
                      />
                      <span className="text-xl font-extrabold">
                        {t("diseaseLooksHealthy")}
                      </span>
                    </div>
                  ) : (
                    <div className="rounded-2xl border-2 border-green-300 bg-green-50 p-4">
                      <span className="block text-xs font-extrabold uppercase text-green-800">
                        {t("diseasePossibleLabel")}
                      </span>
                      <span className="mt-1 block text-2xl font-extrabold text-green-950">
                        {activeReport.diseaseName}
                      </span>
                    </div>
                  )}

                  {/* Severity + Confidence Badges */}
                  <div className="flex flex-wrap gap-2.5">
                    {(() => {
                      const sev =
                        SEVERITY_META[activeReport.severity] ||
                        SEVERITY_META.unknown;
                      return (
                        <span
                          className={`inline-flex rounded-full border px-3.5 py-1 text-sm font-extrabold ${sev.badgeClass}`}
                        >
                          {t("diseaseSeverityLabel")}: {t(sev.labelKey)}
                        </span>
                      );
                    })()}
                    <span className="inline-flex rounded-full border border-slate-300 bg-slate-100 px-3.5 py-1 text-sm font-extrabold text-slate-900">
                      {t("diseaseConfidenceEstimatePrefix")}:{" "}
                      {t(
                        CONFIDENCE_META[activeReport.confidence] ||
                          "diseaseConfidenceLow"
                      )}
                    </span>
                  </div>
                </div>
              </div>

              {activeReport.symptoms?.length > 0 && (
                <div className="space-y-1.5">
                  <h3 className="text-lg font-extrabold text-green-950">
                    {t("diseaseSymptomsHeading")}
                  </h3>
                  <ul className="list-disc space-y-1 pl-6 text-base font-medium text-slate-800">
                    {activeReport.symptoms.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}

              {activeReport.treatment?.length > 0 && (
                <div className="space-y-1.5">
                  <h3 className="text-lg font-extrabold text-green-950">
                    {t("diseaseTreatmentHeading")}
                  </h3>
                  <ul className="list-disc space-y-1 pl-6 text-base font-medium text-slate-800">
                    {activeReport.treatment.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {activeReport.prevention?.length > 0 && (
                <div className="space-y-1.5">
                  <h3 className="text-lg font-extrabold text-green-950">
                    {t("diseasePreventionHeading")}
                  </h3>
                  <ul className="list-disc space-y-1 pl-6 text-base font-medium text-slate-800">
                    {activeReport.prevention.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {activeReport.expertAdvice && (
                <div className="flex items-start gap-2.5 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-base font-bold text-amber-950">
                  <ShieldAlert
                    className="mt-0.5 h-5 w-5 shrink-0 text-amber-800"
                    aria-hidden="true"
                  />
                  <div>
                    <span className="block text-xs font-extrabold uppercase">
                      {t("diseaseExpertHeading")}
                    </span>
                    <span>{activeReport.expertAdvice}</span>
                  </div>
                </div>
              )}

              {/* Mandatory Disclaimer */}
              <p className="rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-extrabold text-slate-800">
                {t("diseaseDisclaimer")}
              </p>
            </section>
          )}
        </div>
      )}

      {/* History Tab */}
      {tab === "history" && (
        <section className="space-y-4">
          <h2 className="text-xl font-extrabold text-green-950">
            {t("diseaseHistoryTitle")}
          </h2>

          {loadingHistory ? (
            <div className="rounded-3xl border-2 border-green-200 bg-white p-8 text-center text-lg font-bold text-green-900">
              {t("diseaseLoadingHistory")}
            </div>
          ) : historyReports.length === 0 ? (
            <div className="rounded-3xl border-2 border-green-200 bg-white p-8 text-center">
              <p className="text-xl font-extrabold text-green-950">
                {t("diseaseHistoryEmpty")}
              </p>
            </div>
          ) : (
            <div className="grid gap-4">
              {historyReports.map((rep) => {
                const sev =
                  SEVERITY_META[rep.severity] || SEVERITY_META.unknown;
                const isConfirming = confirmDeleteId === rep.id;
                const summaryTitle = rep.needsMoreImages
                  ? t("diseaseNeedsClearerPhotoTitle")
                  : rep.isHealthy
                    ? t("diseaseLooksHealthy")
                    : rep.diseaseName;

                return (
                  <article
                    key={rep.id}
                    className="space-y-3 rounded-3xl border-2 border-green-200 bg-white p-5 shadow-sm"
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-start gap-4">
                        <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-green-200">
                          <AuthorizedDiseaseImage
                            reportId={rep.id}
                            alt={rep.cropName}
                            className="h-full w-full object-cover"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex rounded-full border px-3 py-0.5 text-xs font-extrabold ${sev.badgeClass}`}
                            >
                              {t(sev.labelKey)}
                            </span>
                            <span className="text-xs font-bold text-slate-600">
                              {formatReportDate(rep.createdAt, uiLanguage)}
                            </span>
                          </div>
                          <h3 className="text-lg font-extrabold text-green-950">
                            {rep.cropName} — {summaryTitle}
                          </h3>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <BigButton
                          icon={Eye}
                          onClick={() => handleOpenReport(rep.id)}
                        >
                          {t("diseaseOpenReportBtn")}
                        </BigButton>
                        <BigButton
                          variant="subtle"
                          icon={Trash2}
                          onClick={() =>
                            setConfirmDeleteId(isConfirming ? null : rep.id)
                          }
                        >
                          {t("deleteProductButton")}
                        </BigButton>
                      </div>
                    </div>

                    {isConfirming && (
                      <div className="rounded-2xl border-2 border-red-300 bg-red-50 p-4">
                        <p className="text-base font-extrabold text-red-950">
                          {t("diseaseConfirmDeleteMsg")}
                        </p>
                        <div className="mt-3 flex flex-wrap gap-3">
                          <BigButton
                            disabled={deletingId === rep.id}
                            onClick={() => handleDeleteReport(rep.id)}
                            className="border-red-800 bg-red-700 text-white hover:bg-red-800"
                          >
                            {deletingId === rep.id
                              ? t("pleaseWait")
                              : t("deleteProductButton")}
                          </BigButton>
                          <BigButton
                            variant="secondary"
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            {t("cancelButton")}
                          </BigButton>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}

              {historyPage < historyTotalPages && (
                <BigButton
                  variant="secondary"
                  onClick={() => loadHistory(historyPage + 1)}
                >
                  {t("lowDataLoadMoreBtn")}
                </BigButton>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
