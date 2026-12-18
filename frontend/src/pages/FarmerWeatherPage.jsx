import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CloudRain,
  Droplets,
  MapPin,
  MapPinned,
  RefreshCw,
  ShieldAlert,
  Square,
  Thermometer,
  Volume2,
  WifiOff,
  Wind,
} from "lucide-react";
import { useTranslation } from "../hooks/useTranslation";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import { getCombinedWeather } from "../services/weatherService";
import { getWeatherIconComponent } from "../utils/weatherIcons";

function formatLocalTime(isoStr, language) {
  if (!isoStr) return "";
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return "";
  const localeMap = { en: "en-IN", te: "te-IN", hi: "hi-IN" };
  return d.toLocaleTimeString(localeMap[language] || "en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDayLabel(dateStr, index, language, todayLabel) {
  if (index === 0) return todayLabel;
  if (!dateStr) return "";
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  const localeMap = { en: "en-IN", te: "te-IN", hi: "hi-IN" };
  return d.toLocaleDateString(localeMap[language] || "en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function formatShortDate(dateStr, language) {
  if (!dateStr) return "";
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  const localeMap = { en: "en-IN", te: "te-IN", hi: "hi-IN" };
  return d.toLocaleDateString(localeMap[language] || "en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function fillTemplate(template, values = {}) {
  return String(template || "").replace(/\{(\w+)\}/g, (_m, key) =>
    values[key] !== undefined && values[key] !== null ? String(values[key]) : ""
  );
}

function mapWeatherErrorKey(err) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return "weatherErrOffline";
  }
  const code = err?.data?.errorCode;
  if (code === "NO_LOCATION_SAVED") return "NO_LOCATION_SAVED";
  if (code === "WEATHER_MISSING_KEY" || code === "WEATHER_INVALID_KEY") {
    return "weatherErrNotConfigured";
  }
  if (code === "WEATHER_QUOTA_EXCEEDED" || code === "WEATHER_RATE_LIMIT" || err?.status === 429) {
    return "weatherErrRateLimit";
  }
  if (code === "WEATHER_TIMEOUT" || err?.status === 504) {
    return "weatherErrTimeout";
  }
  if (code === "LOCATION_NOT_FOUND" || err?.status === 404) {
    return "weatherErrNotFound";
  }
  return "weatherErrServer";
}

export function FarmerWeatherPage() {
  const { t, language } = useTranslation();
  const navigate = useNavigate();
  const speechSynth = useSpeechSynthesis();

  const [selectedFarmId, setSelectedFarmId] = useState("");
  const [weather, setWeather] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorKey, setErrorKey] = useState("");
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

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

  async function loadWeather({ farmId = selectedFarmId, refresh = false } = {}) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setErrorKey("weatherErrOffline");
      setLoading(false);
      setRefreshing(false);
      return;
    }

    if (refresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorKey("");

    try {
      const data = await getCombinedWeather({
        farmId: farmId || undefined,
        refresh,
      });
      setWeather(data);
      if (data.selectedFarm?.id && !farmId) {
        setSelectedFarmId(data.selectedFarm.id);
      }
    } catch (err) {
      setErrorKey(mapWeatherErrorKey(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    loadWeather({ farmId: selectedFarmId, refresh: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedFarmId]);

  useEffect(() => {
    speechSynth.stop();
    speechSynth.clearError();
  }, [language]); // eslint-disable-line react-hooks/exhaustive-deps

  function renderConditionText(conditionKey) {
    const key = `weatherCond_${conditionKey || "unknown"}`;
    const translated = t(key);
    return translated && translated !== key ? translated : t("weatherCond_unknown");
  }

  function renderWarningText(warn) {
    const key = `weatherWarn_${warn.type}`;
    const dayText = formatShortDate(warn.day, language);
    return fillTemplate(t(key), {
      day: dayText,
      value: warn.value,
      mm: warn.rainMm ?? 0,
    });
  }

  function renderSuggestionText(sug) {
    const params = { ...(sug.params || {}) };
    if (params.day) {
      params.day = formatShortDate(params.day, language);
    }
    return fillTemplate(t(sug.key), params);
  }

  function buildSpeechSummary() {
    if (!weather?.current) return "";
    const cur = weather.current;
    const parts = [
      `${t("weatherPageTitle")}. ${weather.locationName || ""}.`,
      `${cur.tempC} °C, ${renderConditionText(cur.conditionKey)}.`,
      `${t("weatherHumidity")} ${cur.humidity}%.`,
      `${t("weatherWind")} ${cur.windKmh} km/h.`,
      `${t("weatherRainChance")} ${cur.rainChance}%.`,
    ];

    if (weather.warnings?.length > 0) {
      parts.push(t("weatherWarningsHeading") + ".");
      weather.warnings.slice(0, 3).forEach((w) => parts.push(renderWarningText(w)));
    }

    if (weather.suggestions?.length > 0) {
      parts.push(t("weatherSuggestionsHeading") + ".");
      weather.suggestions.forEach((s) => parts.push(renderSuggestionText(s)));
    }
    return parts.join(" ");
  }

  function handleListenToggle() {
    if (speechSynth.isSpeaking && speechSynth.speakingId === "weather-summary") {
      speechSynth.stop();
    } else {
      speechSynth.speak(buildSpeechSummary(), {
        lang: language,
        id: "weather-summary",
      });
    }
  }

  const CurrentIcon = getWeatherIconComponent(weather?.current?.conditionKey);
  const updatedTimeStr = formatLocalTime(weather?.fetchedAt, language);

  const missingVoiceKey = speechSynth.errorCode
    ? speechSynth.errorCode === "no_voice"
      ? speechSynth.missingVoiceLang === "te"
        ? "voiceMissingTe"
        : speechSynth.missingVoiceLang === "hi"
          ? "voiceMissingHi"
          : "voiceMissingEn"
      : "voiceUnsupportedOutput"
    : "";

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate("/farmer/dashboard")}
          className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-2xl border-2 border-green-300 bg-white px-4 py-2 text-base font-extrabold text-green-950 transition hover:bg-green-50"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>{t("backToDashboard")}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {weather?.current && (
            <button
              type="button"
              onClick={handleListenToggle}
              className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-2xl border-2 border-green-700 bg-green-50 px-4 py-2 text-base font-extrabold text-green-950 hover:bg-green-100"
            >
              {speechSynth.isSpeaking &&
              speechSynth.speakingId === "weather-summary" ? (
                <>
                  <Square className="h-5 w-5" aria-hidden="true" />
                  <span>{t("voiceStopBtn")}</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-5 w-5" aria-hidden="true" />
                  <span>{t("voiceListenBtn")}</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            disabled={loading || refreshing}
            onClick={() => loadWeather({ farmId: selectedFarmId, refresh: true })}
            className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-2xl bg-green-800 px-4 py-2 text-base font-extrabold text-white shadow-sm hover:bg-green-900 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-5 w-5 ${refreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>
              {refreshing ? t("weatherRefreshingBtn") : t("weatherRefreshBtn")}
            </span>
          </button>
        </div>
      </div>

      {/* Offline Banner */}
      {!isOnline && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-base font-bold text-amber-950"
        >
          <WifiOff className="h-6 w-6 shrink-0 text-amber-800" aria-hidden="true" />
          <span>{t("weatherErrOffline")}</span>
        </div>
      )}

      {/* Missing Voice Notice */}
      {missingVoiceKey && (
        <div
          role="status"
          className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-base font-bold text-amber-950"
        >
          {t(missingVoiceKey)}
        </div>
      )}

      {/* Farm Selector (when multiple farms exist) */}
      {weather?.farms && weather.farms.length > 1 && (
        <div className="rounded-2xl border-2 border-green-200 bg-white p-4">
          <label
            htmlFor="weather-farm-select"
            className="block text-sm font-extrabold text-green-950"
          >
            {t("weatherSelectFarmLabel")}
          </label>
          <select
            id="weather-farm-select"
            value={selectedFarmId}
            onChange={(e) => setSelectedFarmId(e.target.value)}
            className="mt-1.5 min-h-12 w-full rounded-2xl border-2 border-green-300 bg-white px-4 py-2.5 text-base font-bold text-slate-900 focus:border-green-700 focus:outline-none"
          >
            {weather.farms.map((farm) => (
              <option key={farm.id} value={farm.id}>
                {farm.farmName} — {farm.location}
              </option>
            ))}
          </select>
        </div>
      )}

      {loading ? (
        <div className="space-y-4 rounded-3xl border-2 border-green-200 bg-white p-6">
          <div className="h-8 w-48 animate-pulse rounded-xl bg-green-100" />
          <div className="h-24 w-full animate-pulse rounded-2xl bg-green-50" />
          <p className="text-base font-bold text-green-900">
            {t("weatherLoadingMsg")}
          </p>
        </div>
      ) : errorKey === "NO_LOCATION_SAVED" ? (
        <section className="space-y-4 rounded-3xl border-2 border-green-300 bg-green-50 p-6 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-green-800 text-white">
            <MapPinned className="h-8 w-8" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-extrabold text-green-950">
            {t("weatherNoLocationTitle")}
          </h1>
          <p className="mx-auto max-w-lg text-base text-slate-800">
            {t("weatherNoLocationBody")}
          </p>
          <button
            type="button"
            onClick={() => navigate("/farmer/farm")}
            className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-2xl bg-green-800 px-6 py-3 text-base font-extrabold text-white hover:bg-green-900"
          >
            <MapPin className="h-5 w-5" aria-hidden="true" />
            <span>{t("weatherGoToFarmBtn")}</span>
          </button>
        </section>
      ) : errorKey ? (
        <div
          role="alert"
          className="rounded-3xl border-2 border-red-300 bg-red-50 p-6 text-base font-bold text-red-950"
        >
          {t(errorKey)}
        </div>
      ) : weather?.current ? (
        <>
          {/* Stale Fallback Banner */}
          {weather.stale && (
            <div
              role="status"
              className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-base font-bold text-amber-950"
            >
              {fillTemplate(t("weatherStaleBanner"), {
                time: updatedTimeStr,
                mins: weather.staleAgeMinutes,
              })}
            </div>
          )}

          {/* Current Weather Card */}
          <section className="rounded-3xl border-2 border-green-300 bg-green-800 p-6 text-white shadow-md">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="inline-flex items-center gap-1.5 text-base font-bold text-green-100">
                  <MapPin className="h-5 w-5" aria-hidden="true" />
                  <span>{weather.locationName}</span>
                </p>
                <div className="mt-3 flex items-center gap-4">
                  <span className="text-5xl font-extrabold sm:text-6xl">
                    {weather.current.tempC}°C
                  </span>
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15">
                    <CurrentIcon className="h-10 w-10 text-white" aria-hidden="true" />
                  </div>
                </div>
                <p className="mt-2 text-2xl font-extrabold">
                  {renderConditionText(weather.current.conditionKey)}
                </p>
                <p className="mt-1 text-base font-semibold text-green-100">
                  {fillTemplate(t("weatherFeelsLike"), {
                    temp: weather.current.feelsLikeC,
                  })}
                </p>
              </div>

              <div className="text-left sm:text-right">
                <p className="text-sm font-bold text-green-100">
                  {fillTemplate(t("weatherUpdatedAt"), { time: updatedTimeStr })}
                </p>
                <p className="mt-1 text-xs font-semibold text-green-200">
                  {fillTemplate(t("weatherSourceLabel"), { source: weather.source })}
                </p>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl bg-white/15 p-3.5 text-center">
                <Droplets className="mx-auto h-5 w-5 text-green-100" aria-hidden="true" />
                <span className="mt-1 block text-xs font-bold text-green-100">
                  {t("weatherHumidity")}
                </span>
                <span className="mt-0.5 block text-lg font-extrabold">
                  {weather.current.humidity}%
                </span>
              </div>

              <div className="rounded-2xl bg-white/15 p-3.5 text-center">
                <Wind className="mx-auto h-5 w-5 text-green-100" aria-hidden="true" />
                <span className="mt-1 block text-xs font-bold text-green-100">
                  {t("weatherWind")}
                </span>
                <span className="mt-0.5 block text-lg font-extrabold">
                  {weather.current.windKmh} km/h
                </span>
              </div>

              <div className="rounded-2xl bg-white/15 p-3.5 text-center">
                <CloudRain className="mx-auto h-5 w-5 text-green-100" aria-hidden="true" />
                <span className="mt-1 block text-xs font-bold text-green-100">
                  {t("weatherRainChance")}
                </span>
                <span className="mt-0.5 block text-lg font-extrabold">
                  {weather.current.rainChance}%
                </span>
              </div>
            </div>
          </section>

          {/* 5-Day Forecast */}
          <section className="space-y-3 rounded-3xl border-2 border-green-200 bg-white p-5 sm:p-6">
            <h2 className="text-xl font-extrabold text-green-950">
              {t("weatherForecastHeading")}
            </h2>

            <div className="grid gap-3 sm:grid-cols-5">
              {(weather.forecast || []).map((day, idx) => {
                const DayIcon = getWeatherIconComponent(day.conditionKey);
                return (
                  <div
                    key={day.date}
                    className="flex items-center justify-between rounded-2xl border-2 border-green-200 bg-green-50 p-3.5 sm:flex-col sm:items-center sm:text-center"
                  >
                    <div>
                      <p className="text-base font-extrabold text-green-950">
                        {formatDayLabel(day.date, idx, language, t("weatherTodayLabel"))}
                      </p>
                      <p className="text-xs font-bold text-slate-600 sm:mt-1">
                        {renderConditionText(day.conditionKey)}
                      </p>
                    </div>

                    <DayIcon className="h-8 w-8 text-green-800 sm:my-2" aria-hidden="true" />

                    <div className="text-right sm:text-center">
                      <p className="text-base font-extrabold text-green-950">
                        <Thermometer className="mr-1 inline h-4 w-4 text-green-700" aria-hidden="true" />
                        {day.maxTemp}° / {day.minTemp}°
                      </p>
                      <p className="text-xs font-bold text-blue-900">
                        {day.rainChance}% {t("weatherRainChance")}
                      </p>
                      {Number(day.rainMm) > 0 && (
                        <p className="text-xs font-semibold text-slate-600">
                          {fillTemplate(t("weatherRainMm"), { mm: day.rainMm })}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Forecast Warnings */}
          <section className="space-y-3 rounded-3xl border-2 border-amber-300 bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-6 w-6 text-amber-700" aria-hidden="true" />
                <h2 className="text-xl font-extrabold text-green-950">
                  {t("weatherWarningsHeading")}
                </h2>
              </div>
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-950">
                {t("weatherForecastWarningBadge")}
              </span>
            </div>

            {weather.warnings?.length > 0 ? (
              <ul className="space-y-2.5">
                {weather.warnings.map((w, idx) => (
                  <li
                    key={`${w.type}-${w.day}-${idx}`}
                    className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-base font-bold text-amber-950"
                  >
                    {renderWarningText(w)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-2xl bg-green-50 p-3.5 text-base font-semibold text-green-900">
                {t("weatherNoWarnings")}
              </p>
            )}
          </section>

          {/* Official Provider Alerts (only when present) */}
          {weather.officialAlerts?.length > 0 && (
            <section className="space-y-3 rounded-3xl border-2 border-red-300 bg-red-50 p-5 sm:p-6">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-6 w-6 text-red-700" aria-hidden="true" />
                <h2 className="text-xl font-extrabold text-red-950">
                  {t("weatherOfficialAlertsHeading")}
                </h2>
              </div>
              <ul className="space-y-2.5">
                {weather.officialAlerts.map((alert, idx) => (
                  <li
                    key={idx}
                    className="rounded-2xl border border-red-200 bg-white p-3.5 text-sm text-slate-900"
                  >
                    <p className="font-extrabold text-red-950">{alert.headline}</p>
                    <p className="mt-1 text-xs font-bold text-slate-600">
                      {alert.source}
                    </p>
                    {alert.description && <p className="mt-1.5">{alert.description}</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Rule-Based Farming Suggestions */}
          <section className="space-y-3 rounded-3xl border-2 border-green-300 bg-white p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-6 w-6 text-green-700" aria-hidden="true" />
              <h2 className="text-xl font-extrabold text-green-950">
                {t("weatherSuggestionsHeading")}
              </h2>
            </div>

            {weather.suggestions?.length > 0 ? (
              <ul className="space-y-2.5">
                {weather.suggestions.map((sug, idx) => (
                  <li
                    key={`${sug.key}-${idx}`}
                    className="rounded-2xl border border-green-200 bg-green-50 p-3.5 text-base font-bold text-green-950"
                  >
                    {renderSuggestionText(sug)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-2xl bg-green-50 p-3.5 text-base font-semibold text-green-900">
                {t("weatherSugNone")}
              </p>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
