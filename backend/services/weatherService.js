const DEFAULT_TIMEOUT_MS = 12000;
const THREE_HOURS_MS = 3 * 60 * 60 * 1000;

// In-memory cache keyed by rounded coordinates (lat.toFixed(2),lon.toFixed(2))
const weatherCache = new Map();

export class WeatherServiceError extends Error {
  /**
   * @param {string} errorCode
   * @param {number} httpStatus
   * @param {string} message
   */
  constructor(errorCode, httpStatus, message) {
    super(message);
    this.name = "WeatherServiceError";
    this.errorCode = errorCode;
    this.httpStatus = httpStatus;
  }
}

export function getWeatherProvider() {
  const provider = (process.env.WEATHER_PROVIDER || "openweathermap").trim().toLowerCase();
  return provider === "weatherapi" ? "weatherapi" : "openweathermap";
}

function getApiKey() {
  const key = (process.env.WEATHER_API_KEY || "").trim();
  if (!key || key === "your_weather_api_key_here") {
    return "";
  }
  return key;
}

function getCacheTtlMs() {
  const mins = Number(process.env.WEATHER_CACHE_MINUTES);
  const validMins = Number.isFinite(mins) && mins > 0 ? mins : 30;
  return validMins * 60 * 1000;
}

export function roundCoordKey(lat, lon) {
  return `${Number(lat).toFixed(2)},${Number(lon).toFixed(2)}`;
}

export function clearWeatherCache() {
  weatherCache.clear();
}

export function setCachedWeatherEntry(lat, lon, data, timestampMs = Date.now()) {
  const key = roundCoordKey(lat, lon);
  weatherCache.set(key, { data, cachedAtMs: timestampMs });
}

export function getCachedWeatherEntry(lat, lon, nowMs = Date.now()) {
  const key = roundCoordKey(lat, lon);
  const entry = weatherCache.get(key);
  if (!entry) return null;
  const ageMs = Math.max(0, nowMs - entry.cachedAtMs);
  return {
    data: entry.data,
    cachedAtMs: entry.cachedAtMs,
    ageMs,
    isFresh: ageMs <= getCacheTtlMs(),
    isUsableStale: ageMs <= THREE_HOURS_MS,
  };
}

/**
 * Normalizes OpenWeatherMap weather condition IDs (https://openweathermap.org/weather-conditions)
 * into clean app condition keys so frontend translates all 3 languages accurately.
 */
export function normalizeOwmConditionCode(id) {
  const code = Number(id);
  if (!Number.isFinite(code)) return "unknown";
  if (code >= 200 && code < 300) return "thunderstorm";
  if (code >= 300 && code < 400) return "drizzle";
  if (code >= 500 && code < 600) {
    return code >= 502 && code <= 531 ? "heavy_rain" : "rain";
  }
  if (code >= 600 && code < 700) return "snow";
  if (code === 701 || code === 741) return "fog";
  if (code >= 700 && code < 800) return "haze";
  if (code === 800) return "clear";
  if (code === 801 || code === 802) return "partly_cloudy";
  if (code === 803 || code === 804) return "cloudy";
  return "unknown";
}

/**
 * Normalizes WeatherAPI condition codes into the exact same condition keys.
 */
export function normalizeWeatherApiCode(code) {
  const c = Number(code);
  if (!Number.isFinite(c)) return "unknown";
  if (c === 1000) return "clear";
  if (c === 1003) return "partly_cloudy";
  if (c === 1006 || c === 1009) return "cloudy";
  if (c === 1030 || c === 1135 || c === 1147) return "fog";
  if (c === 1036) return "haze";
  if ([1087, 1273, 1276, 1279, 1282].includes(c)) return "thunderstorm";
  if ([1063, 1072, 1150, 1153, 1168, 1171].includes(c)) return "drizzle";
  if ([1192, 1195, 1201, 1243, 1246].includes(c)) return "heavy_rain";
  if ([1180, 1183, 1186, 1189, 1198, 1240].includes(c)) return "rain";
  if (c >= 1204 && c <= 1237) return "snow";
  return "unknown";
}

/**
 * Summarizes OpenWeatherMap 5-day / 3-hour list entries into up to 5 daily objects.
 */
export function summarizeOwmForecastDays(list = []) {
  const byDate = new Map();

  for (const item of list) {
    const dateStr =
      typeof item.dt_txt === "string"
        ? item.dt_txt.slice(0, 10)
        : new Date(Number(item.dt) * 1000).toISOString().slice(0, 10);

    if (!byDate.has(dateStr)) {
      byDate.set(dateStr, {
        date: dateStr,
        minTemps: [],
        maxTemps: [],
        pops: [],
        rainMm: 0,
        windsKmh: [],
        conditionCounts: new Map(),
      });
    }

    const bucket = byDate.get(dateStr);
    const minT = Number(item.main?.temp_min ?? item.main?.temp);
    const maxT = Number(item.main?.temp_max ?? item.main?.temp);
    if (Number.isFinite(minT)) bucket.minTemps.push(minT);
    if (Number.isFinite(maxT)) bucket.maxTemps.push(maxT);

    const pop = Number(item.pop ?? 0);
    if (Number.isFinite(pop)) bucket.pops.push(pop);

    const rain3h = Number(item.rain?.["3h"] ?? 0);
    if (Number.isFinite(rain3h)) bucket.rainMm += rain3h;

    const windMs = Number(item.wind?.speed ?? 0);
    if (Number.isFinite(windMs)) bucket.windsKmh.push(windMs * 3.6);

    const condKey = normalizeOwmConditionCode(item.weather?.[0]?.id);
    bucket.conditionCounts.set(condKey, (bucket.conditionCounts.get(condKey) || 0) + 1);
  }

  const days = [];
  for (const bucket of byDate.values()) {
    let mainCondition = "unknown";
    let topCount = -1;
    for (const [k, v] of bucket.conditionCounts.entries()) {
      if (v > topCount) {
        topCount = v;
        mainCondition = k;
      }
    }

    const highestPop = bucket.pops.length > 0 ? Math.max(...bucket.pops) : 0;

    days.push({
      date: bucket.date,
      minTemp:
        bucket.minTemps.length > 0
          ? Number(Math.min(...bucket.minTemps).toFixed(1))
          : null,
      maxTemp:
        bucket.maxTemps.length > 0
          ? Number(Math.max(...bucket.maxTemps).toFixed(1))
          : null,
      rainChance: Math.round(highestPop * 100),
      rainMm: Number(bucket.rainMm.toFixed(1)),
      maxWindKmh:
        bucket.windsKmh.length > 0
          ? Math.round(Math.max(...bucket.windsKmh))
          : 0,
      conditionKey: mainCondition,
    });
  }

  return days.slice(0, 5);
}

/**
 * Rule-based forecast warnings generated strictly from real forecast numbers.
 * Labeled as forecast warnings (NOT government official alerts).
 */
export function generateForecastWarnings(current, dailyForecast = []) {
  const rainProbLimit = Number(process.env.WEATHER_WARN_RAIN_PROB || 70);
  const rainMmLimit = Number(process.env.WEATHER_WARN_RAIN_MM || 20);
  const highTempLimit = Number(process.env.WEATHER_WARN_HIGH_TEMP_C || 40);
  const lowTempLimit = Number(process.env.WEATHER_WARN_LOW_TEMP_C || 10);
  const windLimit = Number(process.env.WEATHER_WARN_WIND_KMH || 40);

  const warnings = [];
  const daysToCheck = Array.isArray(dailyForecast) ? dailyForecast.slice(0, 5) : [];

  for (let i = 0; i < daysToCheck.length; i += 1) {
    const day = daysToCheck[i];

    if (
      (Number.isFinite(day.rainChance) && day.rainChance >= rainProbLimit) ||
      (Number.isFinite(day.rainMm) && day.rainMm >= rainMmLimit)
    ) {
      warnings.push({
        type: "heavy_rain",
        level: "high",
        day: day.date,
        dayIndex: i,
        value: day.rainChance,
        rainMm: day.rainMm ?? 0,
        sourceKind: "forecast_warning",
      });
    }

    if (Number.isFinite(day.maxTemp) && day.maxTemp > highTempLimit) {
      warnings.push({
        type: "high_temperature",
        level: "high",
        day: day.date,
        dayIndex: i,
        value: day.maxTemp,
        sourceKind: "forecast_warning",
      });
    }

    if (Number.isFinite(day.minTemp) && day.minTemp < lowTempLimit) {
      warnings.push({
        type: "low_temperature",
        level: "medium",
        day: day.date,
        dayIndex: i,
        value: day.minTemp,
        sourceKind: "forecast_warning",
      });
    }

    const windVal = i === 0
      ? Math.max(Number(current?.windKmh || 0), Number(day.maxWindKmh || 0))
      : Number(day.maxWindKmh || 0);

    if (Number.isFinite(windVal) && windVal > windLimit) {
      warnings.push({
        type: "strong_wind",
        level: "medium",
        day: day.date,
        dayIndex: i,
        value: Math.round(windVal),
        sourceKind: "forecast_warning",
      });
    }
  }

  return warnings;
}

/**
 * Rule-based farming suggestions generated strictly from real weather numbers
 * and upcoming harvest dates (never invented, never includes chemical dosages).
 */
export function generateFarmingSuggestions({
  current,
  dailyForecast = [],
  upcomingCrops = [],
} = {}) {
  const suggestions = [];
  const today = dailyForecast[0] || {};
  const tomorrow = dailyForecast[1] || {};

  // 1. Rain tomorrow or today -> postpone spraying/fertilizer application
  const tomorrowRainChance = Number(tomorrow.rainChance || 0);
  const todayRainChance = Number(today.rainChance || 0);
  if (tomorrowRainChance >= 60 || Number(tomorrow.rainMm || 0) >= 5) {
    suggestions.push({
      key: "weatherSugRainTomorrowNoSpray",
      params: { rainChance: tomorrowRainChance, day: tomorrow.date || "" },
    });
  } else if (todayRainChance >= 60 || Number(today.rainMm || 0) >= 5) {
    suggestions.push({
      key: "weatherSugRainTodayDrainage",
      params: { rainChance: todayRainChance, day: today.date || "" },
    });
  }

  // 2. High temperature -> irrigate early morning or evening
  const peakTemp = Math.max(
    Number(current?.tempC ?? -99),
    Number(today.maxTemp ?? -99),
    Number(tomorrow.maxTemp ?? -99)
  );
  if (peakTemp >= 35) {
    suggestions.push({
      key: "weatherSugHighTempIrrigate",
      params: { temp: Number(peakTemp.toFixed(1)) },
    });
  }

  // 3. Strong wind -> avoid spraying
  const peakWind = Math.max(
    Number(current?.windKmh || 0),
    Number(today.maxWindKmh || 0),
    Number(tomorrow.maxWindKmh || 0)
  );
  if (peakWind >= 25) {
    suggestions.push({
      key: "weatherSugStrongWindNoSpray",
      params: { windKmh: Math.round(peakWind) },
    });
  }

  // 4. Low humidity without rain -> check soil moisture
  const humidity = Number(current?.humidity);
  if (Number.isFinite(humidity) && humidity <= 35 && todayRainChance < 30) {
    suggestions.push({
      key: "weatherSugLowHumiditySoil",
      params: { humidity: Math.round(humidity) },
    });
  }

  // 5. Upcoming harvest within 7 days -> rain protection or clear harvest note
  if (Array.isArray(upcomingCrops) && upcomingCrops.length > 0) {
    const rainNext5Days = dailyForecast.some(
      (d) => Number(d.rainChance || 0) >= 50 || Number(d.rainMm || 0) >= 5
    );
    const maxRainChance5d = dailyForecast.reduce(
      (max, d) => Math.max(max, Number(d.rainChance || 0)),
      0
    );
    const cropNames = upcomingCrops
      .slice(0, 2)
      .map((c) => c.cropName)
      .filter(Boolean)
      .join(", ");

    if (rainNext5Days) {
      suggestions.push({
        key: "weatherSugHarvestRainProtect",
        params: { cropName: cropNames || "crop", rainChance: maxRainChance5d },
      });
    } else if (dailyForecast.length > 0) {
      suggestions.push({
        key: "weatherSugHarvestDryWindow",
        params: { cropName: cropNames || "crop" },
      });
    }
  }

  return suggestions;
}

async function fetchJsonWithTimeout(url, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(url, { signal: controller.signal });
  } catch (err) {
    if (err?.name === "AbortError") {
      throw new WeatherServiceError(
        "WEATHER_TIMEOUT",
        504,
        "Weather service took too long to respond. Please try again."
      );
    }
    throw new WeatherServiceError(
      "WEATHER_NETWORK_ERROR",
      503,
      "Could not reach the weather service. Please check your connection."
    );
  } finally {
    clearTimeout(timer);
  }

  const text = await res.text();
  let body = {};
  try {
    body = JSON.parse(text);
  } catch {
    body = { raw: text };
  }

  return { status: res.status, ok: res.ok, body };
}

function throwForHttpStatus(status, body) {
  if (status === 401 || status === 403 || body?.error?.code === 2006 || body?.error?.code === 2008) {
    throw new WeatherServiceError(
      "WEATHER_INVALID_KEY",
      503,
      "Weather service key is invalid or unauthorized."
    );
  }
  if (status === 429 || body?.error?.code === 2007) {
    throw new WeatherServiceError(
      "WEATHER_QUOTA_EXCEEDED",
      429,
      "Weather service daily limit reached right now. Please try again later."
    );
  }
  if (status === 404 || status === 400) {
    throw new WeatherServiceError(
      "LOCATION_NOT_FOUND",
      404,
      "Could not find weather data for this location."
    );
  }
  throw new WeatherServiceError(
    "WEATHER_PROVIDER_ERROR",
    502,
    "Weather provider returned an unexpected error."
  );
}

/**
 * Geocodes a farmer's location text using the configured provider.
 * Returns `{ latitude, longitude, matchedName }` or `null` if nothing found.
 */
export async function geocodeLocation(locationText) {
  const query = String(locationText || "").trim();
  if (!query) return null;

  const key = getApiKey();
  if (!key) {
    return null;
  }

  const provider = getWeatherProvider();

  try {
    if (provider === "weatherapi") {
      const url = `https://api.weatherapi.com/v1/search.json?key=${encodeURIComponent(key)}&q=${encodeURIComponent(query)}`;
      const { ok, body } = await fetchJsonWithTimeout(url, 8000);
      if (!ok || !Array.isArray(body) || body.length === 0) {
        return null;
      }
      const first = body[0];
      if (!Number.isFinite(Number(first.lat)) || !Number.isFinite(Number(first.lon))) {
        return null;
      }
      return {
        latitude: Number(Number(first.lat).toFixed(4)),
        longitude: Number(Number(first.lon).toFixed(4)),
        matchedName: [first.name, first.region, first.country].filter(Boolean).join(", "),
      };
    }

    // Official OpenWeatherMap Direct Geocoding v1.0
    const owmQuery = query.includes(",") ? query : `${query},IN`;
    const url = `https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(owmQuery)}&limit=1&appid=${encodeURIComponent(key)}`;
    const { ok, body } = await fetchJsonWithTimeout(url, 8000);
    if (!ok || !Array.isArray(body) || body.length === 0) {
      return null;
    }
    const first = body[0];
    if (!Number.isFinite(Number(first.lat)) || !Number.isFinite(Number(first.lon))) {
      return null;
    }
    return {
      latitude: Number(Number(first.lat).toFixed(4)),
      longitude: Number(Number(first.lon).toFixed(4)),
      matchedName: [first.name, first.state, first.country].filter(Boolean).join(", "),
    };
  } catch {
    return null;
  }
}

async function fetchLiveFromOpenWeatherMap(lat, lon, apiKey, locationLabel) {
  const currentUrl = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&units=metric&appid=${encodeURIComponent(apiKey)}`;
  const forecastUrl = `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&units=metric&appid=${encodeURIComponent(apiKey)}`;

  const [curRes, fcRes] = await Promise.all([
    fetchJsonWithTimeout(currentUrl),
    fetchJsonWithTimeout(forecastUrl),
  ]);

  if (!curRes.ok) throwForHttpStatus(curRes.status, curRes.body);
  if (!fcRes.ok) throwForHttpStatus(fcRes.status, fcRes.body);

  const cur = curRes.body;
  const fc = fcRes.body;

  const forecastDays = summarizeOwmForecastDays(fc.list || []);
  const todayRainChance = forecastDays[0]?.rainChance ?? 0;

  const windMs = Number(cur.wind?.speed ?? 0);
  const current = {
    tempC: Number(Number(cur.main?.temp ?? 0).toFixed(1)),
    feelsLikeC: Number(Number(cur.main?.feels_like ?? cur.main?.temp ?? 0).toFixed(1)),
    humidity: Math.round(Number(cur.main?.humidity ?? 0)),
    windKmh: Math.round(windMs * 3.6),
    conditionCode: cur.weather?.[0]?.id ?? null,
    conditionKey: normalizeOwmConditionCode(cur.weather?.[0]?.id),
    conditionDescription: cur.weather?.[0]?.description || "",
    rainChance: todayRainChance,
    observedAt: cur.dt ? new Date(Number(cur.dt) * 1000).toISOString() : new Date().toISOString(),
  };

  return {
    current,
    forecast: forecastDays,
    officialAlerts: [],
    locationName:
      locationLabel ||
      [cur.name || fc.city?.name, cur.sys?.country || fc.city?.country].filter(Boolean).join(", "),
    source: "OpenWeatherMap",
  };
}

async function fetchLiveFromWeatherApi(lat, lon, apiKey, locationLabel) {
  const url = `https://api.weatherapi.com/v1/forecast.json?key=${encodeURIComponent(apiKey)}&q=${lat},${lon}&days=5&aqi=no&alerts=yes`;
  const { ok, status, body } = await fetchJsonWithTimeout(url);

  if (!ok) {
    throwForHttpStatus(status, body);
  }

  const cur = body.current || {};
  const daysRaw = body.forecast?.forecastday || [];

  const forecast = daysRaw.slice(0, 5).map((entry) => ({
    date: entry.date,
    minTemp: Number(Number(entry.day?.mintemp_c ?? 0).toFixed(1)),
    maxTemp: Number(Number(entry.day?.maxtemp_c ?? 0).toFixed(1)),
    rainChance: Math.round(Number(entry.day?.daily_chance_of_rain ?? 0)),
    rainMm: Number(Number(entry.day?.totalprecip_mm ?? 0).toFixed(1)),
    maxWindKmh: Math.round(Number(entry.day?.maxwind_kph ?? 0)),
    conditionCode: entry.day?.condition?.code ?? null,
    conditionKey: normalizeWeatherApiCode(entry.day?.condition?.code),
    conditionDescription: entry.day?.condition?.text || "",
  }));

  const current = {
    tempC: Number(Number(cur.temp_c ?? 0).toFixed(1)),
    feelsLikeC: Number(Number(cur.feelslike_c ?? cur.temp_c ?? 0).toFixed(1)),
    humidity: Math.round(Number(cur.humidity ?? 0)),
    windKmh: Math.round(Number(cur.wind_kph ?? 0)),
    conditionCode: cur.condition?.code ?? null,
    conditionKey: normalizeWeatherApiCode(cur.condition?.code),
    conditionDescription: cur.condition?.text || "",
    rainChance: forecast[0]?.rainChance ?? 0,
    observedAt: cur.last_updated
      ? new Date(cur.last_updated.replace(" ", "T")).toISOString()
      : new Date().toISOString(),
  };

  const officialAlertsRaw = Array.isArray(body.alerts?.alert) ? body.alerts.alert : [];
  const officialAlerts = officialAlertsRaw.map((a) => ({
    headline: a.headline || a.event || "Official Weather Alert",
    severity: a.severity || "",
    effective: a.effective || null,
    expires: a.expires || null,
    source: a.areas ? `WeatherAPI Alerts (${a.areas})` : "Official Weather Feed",
    description: a.desc || "",
  }));

  return {
    current,
    forecast,
    officialAlerts,
    locationName:
      locationLabel ||
      [body.location?.name, body.location?.region, body.location?.country]
        .filter(Boolean)
        .join(", "),
    source: "WeatherAPI.com",
  };
}

/**
 * Fetches live or cached weather for coordinates, enforcing 30-minute fresh TTL
 * and max 3-hour stale fallback on provider outage. Never fabricates weather data.
 */
export async function fetchWeatherForCoordinates({
  latitude,
  longitude,
  locationName = "",
  forceRefresh = false,
  nowMs = Date.now(),
}) {
  if (!Number.isFinite(Number(latitude)) || !Number.isFinite(Number(longitude))) {
    throw new WeatherServiceError(
      "NO_LOCATION_SAVED",
      400,
      "Please save your farm location coordinates first."
    );
  }

  const lat = Number(latitude);
  const lon = Number(longitude);

  const cached = getCachedWeatherEntry(lat, lon, nowMs);
  if (!forceRefresh && cached && cached.isFresh) {
    return {
      ...cached.data,
      stale: false,
      staleAgeMinutes: 0,
    };
  }

  const apiKey = getApiKey();
  if (!apiKey) {
    throw new WeatherServiceError(
      "WEATHER_MISSING_KEY",
      503,
      "Weather service is not configured on the server."
    );
  }

  const provider = getWeatherProvider();

  try {
    const live =
      provider === "weatherapi"
        ? await fetchLiveFromWeatherApi(lat, lon, apiKey, locationName)
        : await fetchLiveFromOpenWeatherMap(lat, lon, apiKey, locationName);

    const payload = {
      current: live.current,
      forecast: live.forecast,
      officialAlerts: live.officialAlerts,
      locationName: live.locationName,
      source: live.source,
      fetchedAt: new Date(nowMs).toISOString(),
      coordinates: {
        latitude: Number(lat.toFixed(4)),
        longitude: Number(lon.toFixed(4)),
      },
    };

    setCachedWeatherEntry(lat, lon, payload, nowMs);

    return {
      ...payload,
      stale: false,
      staleAgeMinutes: 0,
    };
  } catch (err) {
    // Only fall back to cached weather if <= 3 hours old AND error is transient outage/quota (not invalid key or missing location)
    const fallbackAllowed =
      err instanceof WeatherServiceError &&
      ["WEATHER_TIMEOUT", "WEATHER_NETWORK_ERROR", "WEATHER_QUOTA_EXCEEDED", "WEATHER_PROVIDER_ERROR"].includes(
        err.errorCode
      );

    if (fallbackAllowed && cached && cached.isUsableStale) {
      return {
        ...cached.data,
        stale: true,
        staleAgeMinutes: Math.max(1, Math.round(cached.ageMs / 60000)),
      };
    }

    if (err instanceof WeatherServiceError) {
      throw err;
    }

    throw new WeatherServiceError(
      "WEATHER_PROVIDER_ERROR",
      502,
      "Failed to fetch weather data."
    );
  }
}
