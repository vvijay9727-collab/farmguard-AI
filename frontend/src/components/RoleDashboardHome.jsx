import { useEffect, useState } from "react";
import { CheckCircle2, KeyRound, LogOut, MapPin, MessageSquareWarning, Phone, PhoneCall, Save, SignalLow } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useLowData } from "../context/LowDataContext";
import { useTranslation } from "../hooks/useTranslation";
import { fetchSmsStatus } from "../services/notificationService";
import { fetchVoiceConfig, stepVoiceSimulator } from "../services/voiceService";
import { BigButton } from "./BigButton";

const BUYER_TYPE_OPTIONS = [
  { value: "individual", labelKey: "buyerTypeIndividual" },
  { value: "retailer", labelKey: "buyerTypeRetailer" },
  { value: "wholesaler", labelKey: "buyerTypeWholesaler" },
  { value: "restaurant", labelKey: "buyerTypeRestaurant" },
  { value: "business", labelKey: "buyerTypeBusiness" },
];

/**
 * Shared protected dashboard foundation for Farmer and Buyer roles,
 * allowing profile & preferred language updates and secure logout.
 */
export function RoleDashboardHome({
  role,
  icon: RoleIcon,
  dashboardTitleKey,
  roleLabelKey,
  noteKey,
}) {
  const { user, updateProfile, setPhonePin, logout } = useAuth();
  const { lowDataMode, setLowDataEnabled } = useLowData();
  const { t, languages } = useTranslation();

  const [name, setName] = useState(user?.name || "");
  const [location, setLocation] = useState(user?.location || "");
  const [preferredLanguage, setPreferredLanguage] = useState(
    user?.preferredLanguage || "en"
  );
  const [buyerType, setBuyerType] = useState(user?.buyerType || "individual");
  const [smsNotifications, setSmsNotifications] = useState(
    Boolean(user?.smsNotifications)
  );
  const [smsStatus, setSmsStatus] = useState({
    smsProvider: "none",
    smsConfigured: false,
  });
  const [voiceConfig, setVoiceConfig] = useState({
    voiceMode: "mock",
    voiceConfigured: false,
    voiceNumber: null,
    simulatorEnabled: false,
  });
  const [phonePin, setPhonePinInput] = useState("");
  const [savingPin, setSavingPin] = useState(false);
  const [pinMessage, setPinMessage] = useState("");
  const [pinError, setPinError] = useState("");

  // Dev-only simulator state
  const [simCallId, setSimCallId] = useState("");
  const [simStep, setSimStep] = useState(0);
  const [simDigits, setSimDigits] = useState("");
  const [simBusy, setSimBusy] = useState(false);
  const [simTranscript, setSimTranscript] = useState([]);
  const [simState, setSimState] = useState("");

  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (user) {
      setName(user.name || "");
      setLocation(user.location || "");
      setPreferredLanguage(user.preferredLanguage || "en");
      setBuyerType(user.buyerType || "individual");
      setSmsNotifications(Boolean(user.smsNotifications));
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    async function loadStatuses() {
      try {
        const [smsInfo, voiceInfo] = await Promise.all([
          fetchSmsStatus(),
          fetchVoiceConfig().catch(() => null),
        ]);
        if (active && smsInfo) setSmsStatus(smsInfo);
        if (active && voiceInfo) setVoiceConfig(voiceInfo);
      } catch {
        // Default to unconfigured if status endpoint is unreachable
      }
    }
    loadStatuses();
    return () => {
      active = false;
    };
  }, []);

  async function handleSavePhonePin(e) {
    e.preventDefault();
    setPinMessage("");
    setPinError("");

    const trimmedPin = phonePin.trim();
    if (!/^[0-9]{4}$/.test(trimmedPin)) {
      setPinError(t("phonePinInvalidError"));
      return;
    }

    setSavingPin(true);
    try {
      await setPhonePin(trimmedPin);
      setPhonePinInput("");
      setPinMessage(t("phonePinSavedMsg"));
    } catch (err) {
      setPinError(err.message || t("phonePinSaveErr"));
    } finally {
      setSavingPin(false);
    }
  }

  async function startSimCall() {
    const newId = `sim-${Date.now()}`;
    setSimCallId(newId);
    setSimStep(0);
    setSimDigits("");
    setSimTranscript([]);
    setSimBusy(true);
    try {
      const res = await stepVoiceSimulator({
        callId: newId,
        step: "0",
        isStart: true,
        digits: "",
      });
      setSimStep(1);
      setSimState(res.state || "");
      setSimTranscript([{ from: "bot", text: res.promptText, action: res.action }]);
    } catch (err) {
      setSimTranscript([{ from: "bot", text: err.message || "Error", action: "hangup" }]);
    } finally {
      setSimBusy(false);
    }
  }

  async function sendSimDigits(overrideDigits) {
    if (!simCallId || simBusy) return;
    const raw = overrideDigits !== undefined ? overrideDigits : simDigits;
    const nextStep = simStep;
    setSimBusy(true);
    try {
      const res = await stepVoiceSimulator({
        callId: simCallId,
        step: String(nextStep),
        digits: String(raw),
      });
      setSimStep(nextStep + 1);
      setSimDigits("");
      setSimState(res.state || "");
      setSimTranscript((prev) => [
        ...prev,
        { from: "user", text: String(raw || "#") },
        { from: "bot", text: res.promptText, action: res.action },
      ]);
    } catch (err) {
      setSimTranscript((prev) => [
        ...prev,
        { from: "bot", text: err.message || "Error", action: "hangup" },
      ]);
    } finally {
      setSimBusy(false);
    }
  }

  async function handleSaveProfile(event) {
    event.preventDefault();
    setStatusMessage("");
    setErrorMessage("");

    if (name.trim().length < 2) {
      setErrorMessage(t("errNameRequired"));
      return;
    }
    if (location.trim().length < 2) {
      setErrorMessage(t("errLocationRequired"));
      return;
    }

    setSaving(true);
    try {
      await updateProfile({
        name: name.trim(),
        location: location.trim(),
        preferredLanguage,
        lowDataMode,
        ...(smsStatus.smsConfigured ? { smsNotifications } : {}),
        ...(role === "buyer" ? { buyerType } : {}),
      });
      setStatusMessage(t("profileSavedMessage"));
    } catch (err) {
      setErrorMessage(err.message || t("errGenericAuth"));
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "mt-1.5 w-full rounded-2xl border-2 border-green-300 bg-white px-4 py-3 text-base text-slate-900 focus:border-green-700 focus:outline-none";

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <section className="rounded-3xl border-2 border-green-300 bg-green-50 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-green-700 text-white">
              <RoleIcon className="h-8 w-8" aria-hidden="true" />
            </div>
            <div>
              <span className="inline-block rounded-full bg-green-700 px-3 py-1 text-xs font-bold text-white">
                {t(roleLabelKey)}
              </span>
              <h1 className="mt-2 text-2xl font-extrabold text-green-950 sm:text-3xl">
                {t("welcomeUserPrefix")}, {user?.name}!
              </h1>
              <p className="text-sm font-semibold text-green-900">
                {t(dashboardTitleKey)}
              </p>
            </div>
          </div>

          <BigButton variant="secondary" icon={LogOut} onClick={logout}>
            {t("logoutButton")}
          </BigButton>
        </div>

        <p className="mt-4 text-base leading-relaxed text-slate-800">
          {t(noteKey)}
        </p>

        <div className="mt-4 flex flex-wrap gap-4 text-sm font-semibold text-green-950">
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 border border-green-200">
            <Phone className="h-4 w-4 text-green-700" aria-hidden="true" />
            {t("profileMobileLabel")}: {user?.mobile}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 border border-green-200">
            <MapPin className="h-4 w-4 text-green-700" aria-hidden="true" />
            {t("profileLocationLabel")}: {user?.location}
          </span>
        </div>
      </section>

      {/* Update Profile Form */}
      <section className="rounded-3xl border-2 border-green-200 bg-white p-6">
        <h2 className="text-xl font-extrabold text-green-950">
          {t("updateProfileTitle")}
        </h2>

        {statusMessage && (
          <div
            role="status"
            className="mt-4 flex items-center gap-2 rounded-2xl border-2 border-green-400 bg-green-50 px-4 py-3 text-base font-semibold text-green-900"
          >
            <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{statusMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 rounded-2xl border-2 border-red-400 bg-red-50 px-4 py-3 text-base font-semibold text-red-900"
          >
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
          <div>
            <label className="block text-base font-bold text-green-950">
              {t("nameLabel")}
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-base font-bold text-green-950">
              {t("locationLabel")}
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-base font-bold text-green-950">
              {t("preferredLanguageLabel")}
            </label>
            <select
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value)}
              className={inputClass}
            >
              {languages.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.nativeName}
                </option>
              ))}
            </select>
          </div>

          {role === "buyer" && (
            <div>
              <label className="block text-base font-bold text-green-950">
                {t("buyerTypeLabel")}
              </label>
              <select
                value={buyerType}
                onChange={(e) => setBuyerType(e.target.value)}
                className={inputClass}
              >
                {BUYER_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {t(opt.labelKey)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* SMS Opt-in Setting */}
          <div className="rounded-2xl border-2 border-green-200 bg-green-50 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <MessageSquareWarning className="h-5 w-5 text-green-700" aria-hidden="true" />
              <span className="text-base font-extrabold text-green-950">
                {t("smsSettingsTitle")}
              </span>
            </div>

            <p className="text-sm font-medium text-slate-700">
              {t("smsHonestExplanation")}
            </p>

            {!smsStatus.smsConfigured && (
              <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-bold text-amber-950">
                {t("smsNotConfiguredNotice")}
              </p>
            )}

            <button
              type="button"
              role="switch"
              aria-checked={smsNotifications}
              disabled={!smsStatus.smsConfigured}
              onClick={() => setSmsNotifications((v) => !v)}
              className={[
                "flex w-full items-center justify-between gap-4 rounded-2xl border-2 px-4 py-3 text-left font-bold transition",
                !smsStatus.smsConfigured
                  ? "cursor-not-allowed border-slate-300 bg-slate-100 text-slate-500"
                  : smsNotifications
                    ? "cursor-pointer border-green-700 bg-green-700 text-white"
                    : "cursor-pointer border-green-300 bg-white text-green-950",
              ].join(" ")}
            >
              <span className="text-base">{t("smsToggleLabel")}</span>
              <span className="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-extrabold text-green-950">
                {smsNotifications && smsStatus.smsConfigured ? "ON" : "OFF"}
              </span>
            </button>
          </div>

          {/* Low-Data Mode Setting */}
          <div className="rounded-2xl border-2 border-green-200 bg-green-50 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <SignalLow className="h-5 w-5 text-green-700" aria-hidden="true" />
              <span className="text-base font-extrabold text-green-950">
                {t("lowDataSettingsTitle")}
              </span>
            </div>
            <p className="text-sm font-medium text-slate-700">
              {t("lowDataSettingsDesc")}
            </p>
            <button
              type="button"
              role="switch"
              aria-checked={lowDataMode}
              onClick={() => setLowDataEnabled(!lowDataMode)}
              className={[
                "flex w-full cursor-pointer items-center justify-between gap-4 rounded-2xl border-2 px-4 py-3 text-left font-bold transition",
                lowDataMode
                  ? "border-green-700 bg-green-700 text-white"
                  : "border-green-300 bg-white text-green-950",
              ].join(" ")}
            >
              <span className="text-base">
                {lowDataMode ? t("lowDataModeLabel") : t("normalModeLabel")}
              </span>
              <span className="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-extrabold text-green-950">
                {lowDataMode ? "ON" : "OFF"}
              </span>
            </button>
          </div>

          <div className="pt-2">
            <BigButton type="submit" icon={Save} disabled={saving} fullWidth>
              {saving ? t("pleaseWait") : t("saveProfileButton")}
            </BigButton>
          </div>
        </form>
      </section>

      {role === "farmer" && (
        <section className="space-y-5 rounded-3xl border-2 border-green-300 bg-white p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-green-800 text-white">
              <PhoneCall className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-extrabold text-green-950">
                  {t("phoneAssistantTitle")}
                </h2>
                {user?.hasPhonePin && (
                  <span className="rounded-full bg-green-100 px-3 py-0.5 text-xs font-extrabold text-green-900">
                    {t("phonePinSetBadge")}
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm font-medium text-slate-700">
                {t("phoneAssistantDesc")}
              </p>
            </div>
          </div>

          {!voiceConfig.voiceConfigured || voiceConfig.voiceMode === "mock" ? (
            <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-sm font-bold text-amber-950">
              {t("phoneServiceNotConnected")}
            </div>
          ) : (
            <div className="rounded-2xl border-2 border-green-300 bg-green-50 p-4">
              <p className="text-xs font-bold uppercase text-green-900">
                {t("phoneNumberToCallLabel")}
              </p>
              <p className="mt-1 text-xl font-extrabold text-green-950">
                {voiceConfig.voiceNumber}
              </p>
            </div>
          )}

          {pinError && (
            <div
              role="alert"
              className="rounded-2xl border-2 border-red-400 bg-red-50 px-4 py-3 text-base font-bold text-red-900"
            >
              {pinError}
            </div>
          )}

          {pinMessage && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-2xl border-2 border-green-400 bg-green-50 px-4 py-3 text-base font-bold text-green-950"
            >
              <CheckCircle2 className="h-5 w-5 text-green-700" aria-hidden="true" />
              <span>{pinMessage}</span>
            </div>
          )}

          <form onSubmit={handleSavePhonePin} className="space-y-3">
            <label
              htmlFor="farmer-phone-pin"
              className="block text-base font-bold text-green-950"
            >
              {user?.hasPhonePin ? t("phonePinChangeLabel") : t("phonePinSetLabel")}
            </label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                id="farmer-phone-pin"
                type="password"
                inputMode="numeric"
                pattern="[0-9]{4}"
                maxLength={4}
                autoComplete="off"
                value={phonePin}
                onChange={(e) =>
                  setPhonePinInput(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))
                }
                placeholder={t("phonePinPlaceholder")}
                className={inputClass + " sm:mt-0 sm:max-w-xs"}
              />
              <BigButton type="submit" icon={KeyRound} disabled={savingPin}>
                {savingPin ? t("pleaseWait") : t("phonePinSaveButton")}
              </BigButton>
            </div>
            <p className="text-xs font-semibold text-slate-600">
              {t("phonePinHint")}
            </p>
          </form>

          {voiceConfig.simulatorEnabled && (
            <div className="space-y-3 rounded-2xl border-2 border-dashed border-amber-400 bg-amber-50/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full bg-amber-200 px-3 py-1 text-xs font-extrabold text-amber-950">
                  {t("phoneSimulatorBadge")}
                </span>
                <BigButton type="button" onClick={startSimCall} disabled={simBusy}>
                  {t("phoneSimulatorStartBtn")}
                </BigButton>
              </div>

              {simTranscript.length > 0 && (
                <div className="max-h-60 space-y-2 overflow-y-auto rounded-2xl border border-amber-200 bg-white p-3">
                  {simTranscript.map((entry, idx) => (
                    <div
                      key={idx}
                      className={`rounded-xl px-3 py-2 text-sm font-semibold ${
                        entry.from === "bot"
                          ? "bg-green-50 text-green-950"
                          : "bg-slate-100 text-right text-slate-900"
                      }`}
                    >
                      {entry.from === "user"
                        ? `${t("phoneSimulatorKeypadLabel")}: ${entry.text}`
                        : entry.text}
                    </div>
                  ))}
                </div>
              )}

              {simCallId && simState !== "ENDED" && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={simDigits}
                    onChange={(e) => setSimDigits(e.target.value)}
                    placeholder={t("phoneSimulatorDigitsPlaceholder")}
                    className="min-h-11 flex-1 rounded-xl border-2 border-green-300 bg-white px-3 py-2 text-base font-bold text-slate-900"
                  />
                  <BigButton
                    type="button"
                    disabled={simBusy}
                    onClick={() => sendSimDigits()}
                  >
                    {t("phoneSimulatorSendBtn")}
                  </BigButton>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
