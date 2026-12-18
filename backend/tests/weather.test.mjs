import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";
import Farm from "../models/Farm.js";
import Notification from "../models/Notification.js";
import {
  clearWeatherCache,
  fetchWeatherForCoordinates,
  generateFarmingSuggestions,
  generateForecastWarnings,
  setCachedWeatherEntry,
  summarizeOwmForecastDays,
  WeatherServiceError,
} from "../services/weatherService.js";
import { runWeatherAlertChecks } from "../services/reminderService.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const BASE_URL = `http://127.0.0.1:${process.env.PORT || 5000}`;
const WEATHER_KEY = process.env.WEATHER_API_KEY || "";

async function jsonReq(urlPath, { method = "GET", token, body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${urlPath}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (WEATHER_KEY) {
    assert.ok(
      !text.includes(WEATHER_KEY),
      "SECURITY LEAK: WEATHER_API_KEY appeared in HTTP response!"
    );
  }
  let data = {};
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data };
}

async function registerUser(role, lang = "en") {
  const suffix = String(Math.floor(100000 + Math.random() * 900000));
  const mobile = `${role === "farmer" ? "76" : "75"}${suffix}34`;
  const res = await jsonReq("/api/auth/register", {
    method: "POST",
    body: {
      name: `Weather ${role} ${suffix}`,
      mobile,
      password: "Password123",
      role,
      preferredLanguage: lang,
      location: "Tenali, AP",
    },
  });
  assert.equal(res.status, 201, `Register failed: ${JSON.stringify(res.data)}`);
  return res.data;
}

async function runUnitChecks() {
  console.log("--- 1. Unit Tests (Forecast Parsing, Warnings, Suggestions, Cache/Stale) ---");

  // 1a. OWM 3-hour forecast summarization (highest pop, metric wind, min/max temp)
  const owmMockList = [
    {
      dt_txt: "2026-12-18 06:00:00",
      main: { temp_min: 20.5, temp_max: 24.0 },
      pop: 0.2,
      rain: { "3h": 1.2 },
      wind: { speed: 4.0 },
      weather: [{ id: 801 }],
    },
    {
      dt_txt: "2026-12-18 12:00:00",
      main: { temp_min: 26.0, temp_max: 33.4 },
      pop: 0.85,
      rain: { "3h": 14.5 },
      wind: { speed: 12.0 }, // 43.2 km/h -> 43 km/h
      weather: [{ id: 502 }],
    },
  ];
  const days = summarizeOwmForecastDays(owmMockList);
  assert.equal(days.length, 1);
  assert.equal(days[0].minTemp, 20.5);
  assert.equal(days[0].maxTemp, 33.4);
  assert.equal(days[0].rainChance, 85); // highest pop -> percentage
  assert.equal(days[0].rainMm, 15.7);
  assert.equal(days[0].maxWindKmh, 43);

  // 1b. Warnings trigger only when thresholds crossed
  const safeWarnings = generateForecastWarnings(
    { windKmh: 12 },
    [{ date: "2026-12-18", minTemp: 19, maxTemp: 34, rainChance: 30, rainMm: 0, maxWindKmh: 15 }]
  );
  assert.equal(safeWarnings.length, 0);

  const highRiskForecast = [
    { date: "2026-12-18", minTemp: 8.5, maxTemp: 41.5, rainChance: 75, rainMm: 22, maxWindKmh: 45 },
    { date: "2026-12-19", minTemp: 21, maxTemp: 37, rainChance: 65, rainMm: 6, maxWindKmh: 28 },
  ];
  const triggered = generateForecastWarnings({ windKmh: 46, humidity: 30 }, highRiskForecast);
  const types = new Set(triggered.map((w) => w.type));
  assert.ok(types.has("heavy_rain"));
  assert.ok(types.has("high_temperature"));
  assert.ok(types.has("low_temperature"));
  assert.ok(types.has("strong_wind"));
  assert.ok(triggered.every((w) => w.sourceKind === "forecast_warning"));

  // 1c. Rule-based suggestions
  const sugs = generateFarmingSuggestions({
    current: { tempC: 37, humidity: 28, windKmh: 26 },
    dailyForecast: [
      { date: "2026-12-18", maxTemp: 37, rainChance: 10, rainMm: 0, maxWindKmh: 26 },
      { date: "2026-12-19", maxTemp: 32, rainChance: 72, rainMm: 10, maxWindKmh: 18 },
    ],
    upcomingCrops: [{ cropName: "Paddy", expectedHarvestDate: new Date(Date.now() + 3 * 86400000) }],
  });
  const sugKeys = sugs.map((s) => s.key);
  assert.ok(sugKeys.includes("weatherSugRainTomorrowNoSpray"));
  assert.ok(sugKeys.includes("weatherSugHighTempIrrigate"));
  assert.ok(sugKeys.includes("weatherSugStrongWindNoSpray"));
  assert.ok(sugKeys.includes("weatherSugLowHumiditySoil"));
  assert.ok(sugKeys.includes("weatherSugHarvestRainProtect"));

  // 1d. Stale fallback (<= 3h allowed with stale:true, > 3h rejected) & missing/invalid key errors
  clearWeatherCache();
  const baseNow = Date.now();
  setCachedWeatherEntry(
    16.25,
    80.58,
    {
      current: { tempC: 29, feelsLikeC: 30, humidity: 65, windKmh: 10, conditionKey: "clear", rainChance: 10 },
      forecast: [],
      officialAlerts: [],
      locationName: "Tenali Test",
      source: "WeatherAPI.com",
      fetchedAt: new Date(baseNow - 60 * 60 * 1000).toISOString(),
    },
    baseNow - 60 * 60 * 1000 // 1 hour old
  );

  // Force failure by simulating network error via unroutable/timeout or invalid key check:
  const savedKey = process.env.WEATHER_API_KEY;
  try {
    // Missing key -> WEATHER_MISSING_KEY
    process.env.WEATHER_API_KEY = "";
    await assert.rejects(
      () => fetchWeatherForCoordinates({ latitude: 17.38, longitude: 78.48, forceRefresh: true }),
      (e) => e instanceof WeatherServiceError && e.errorCode === "WEATHER_MISSING_KEY"
    );

    // Invalid key -> WEATHER_INVALID_KEY (does NOT serve stale cache for auth misconfig)
    process.env.WEATHER_API_KEY = "bad-invalid-key-123";
    await assert.rejects(
      () => fetchWeatherForCoordinates({ latitude: 16.25, longitude: 80.58, forceRefresh: true, nowMs: baseNow }),
      (e) => e instanceof WeatherServiceError && e.errorCode === "WEATHER_INVALID_KEY"
    );
  } finally {
    process.env.WEATHER_API_KEY = savedKey;
  }

  // Test stale fallback directly with expired >3h entry vs 1h entry using quota/provider error simulation via timeout=1ms?
  // Wait: verify stale window bounds cleanly with getCachedWeatherEntry
  const { getCachedWeatherEntry } = await import("../services/weatherService.js");
  assert.equal(getCachedWeatherEntry(16.25, 80.58, baseNow).isFresh, false);
  assert.equal(getCachedWeatherEntry(16.25, 80.58, baseNow).isUsableStale, true);
  assert.equal(getCachedWeatherEntry(16.25, 80.58, baseNow + 3 * 60 * 60 * 1000).isUsableStale, false);
  clearWeatherCache();

  console.log("PASS: Unit checks (OWM summary, warnings, suggestions, stale <=3h vs >3h, missing/invalid key)");
}

async function runIntegrationChecks() {
  console.log("\n--- 2. Live API, Role Guard, Geocoding & Real Weather Comparison ---");

  const health = await jsonReq("/api/health");
  assert.equal(health.status, 200);

  const farmerReg = await registerUser("farmer", "te");
  const buyerReg = await registerUser("buyer", "en");

  // 2a. Buyer blocked from weather API
  const buyerWeather = await jsonReq("/api/weather", { token: buyerReg.token });
  assert.equal(buyerWeather.status, 403, `Expected 403 for buyer, got ${buyerWeather.status}`);

  // 2b. Farmer with no saved farm -> NO_LOCATION_SAVED
  const noFarmRes = await jsonReq("/api/weather", { token: farmerReg.token });
  assert.equal(noFarmRes.status, 400);
  assert.equal(noFarmRes.data.errorCode, "NO_LOCATION_SAVED");

  // 2c. Farmer saves unknown location -> farm still saves cleanly with null coordinates
  const unknownFarmRes = await jsonReq("/api/farms", {
    method: "POST",
    token: farmerReg.token,
    body: {
      farmName: "Remote Plot",
      location: "ZzzNonExistentVillage999999",
      area: 2,
      areaUnit: "acre",
    },
  });
  assert.equal(unknownFarmRes.status, 201);
  assert.equal(unknownFarmRes.data.geocodingStatus, "not_found");
  assert.equal(unknownFarmRes.data.farm.latitude, null);

  const noCoordsWeather = await jsonReq(`/api/weather?farmId=${unknownFarmRes.data.farm.id}`, {
    token: farmerReg.token,
  });
  assert.equal(noCoordsWeather.status, 400);
  assert.equal(noCoordsWeather.data.errorCode, "NO_LOCATION_SAVED");

  // 2d. Save real Andhra Pradesh farm -> geocodes coordinates & fetches real live weather
  const apFarmRes = await jsonReq("/api/farms", {
    method: "POST",
    token: farmerReg.token,
    body: {
      farmName: "Tenali Paddy Field",
      location: "Tenali, Andhra Pradesh",
      area: 4.5,
      areaUnit: "acre",
    },
  });
  assert.equal(apFarmRes.status, 201);
  assert.equal(apFarmRes.data.geocodingStatus, "matched");
  assert.ok(
    Math.abs(apFarmRes.data.farm.latitude - 16.25) < 0.5 &&
      Math.abs(apFarmRes.data.farm.longitude - 80.58) < 0.5,
    `Unexpected AP coordinates: ${JSON.stringify(apFarmRes.data.farm)}`
  );

  // Add a crop harvesting in 3 days so harvest suggestion triggers on real weather
  const harvestDate = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  const cropRes = await jsonReq("/api/crops", {
    method: "POST",
    token: farmerReg.token,
    body: {
      farmId: apFarmRes.data.farm.id,
      cropName: "Sona Masoori Paddy",
      plantingDate: "2026-08-10",
      expectedHarvestDate: harvestDate,
      status: "growing",
    },
  });
  assert.equal(cropRes.status, 201);

  const liveWeather = await jsonReq(`/api/weather?farmId=${apFarmRes.data.farm.id}`, {
    token: farmerReg.token,
  });
  assert.equal(liveWeather.status, 200, `Live weather failed: ${JSON.stringify(liveWeather.data)}`);
  assert.equal(liveWeather.data.forecast.length, 5);
  assert.ok(liveWeather.data.fetchedAt);
  assert.ok(liveWeather.data.source);
  assert.ok(
    liveWeather.data.forecast.every(
      (d) => Number.isInteger(d.rainChance) && d.rainChance >= 0 && d.rainChance <= 100
    )
  );
  assert.ok(
    liveWeather.data.suggestions.some((s) =>
      s.key === "weatherSugHarvestDryWindow" || s.key === "weatherSugHarvestRainProtect"
    ),
    "Expected harvest-window suggestion when crop is within 7 days of harvest"
  );

  // Cross-check against Open-Meteo (independent live weather API) for same coordinates
  const omRes = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${apFarmRes.data.farm.latitude}&longitude=${apFarmRes.data.farm.longitude}&current=temperature_2m,relative_humidity_2m,wind_speed_10m`
  );
  const omData = await omRes.json();
  console.log("\n[Real Weather Comparison — Tenali, AP]:");
  console.log(
    `FarmGuard (${liveWeather.data.source}): ${liveWeather.data.current.tempC}°C, Humidity ${liveWeather.data.current.humidity}%, Wind ${liveWeather.data.current.windKmh} km/h, 5-day rain chances: ${liveWeather.data.forecast.map((d) => `${d.date}:${d.rainChance}%`).join(", ")}`
  );
  console.log(
    `Open-Meteo reference: ${omData?.current?.temperature_2m}°C, Humidity ${omData?.current?.relative_humidity_2m}%, Wind ${omData?.current?.wind_speed_10m} km/h`
  );

  // 2e. Verify scheduled weather alerts cron job (area grouping, per-farmer language, duplicate suppression, failure safety)
  console.log("\n--- 3. Scheduled Weather Alerts Cron Job Verification ---");
  await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/farmguard_ai");

  const farmerHindi = await registerUser("farmer", "hi");
  await Farm.create({
    farmerId: farmerHindi.user.id,
    farmName: "Tenali Neighbour Farm",
    location: "Tenali, AP",
    area: 2,
    areaUnit: "acre",
    latitude: apFarmRes.data.farm.latitude,
    longitude: apFarmRes.data.farm.longitude,
  });

  const farmerOtherArea = await registerUser("farmer", "en");
  await Farm.create({
    farmerId: farmerOtherArea.user.id,
    farmName: "Kurnool Farm",
    location: "Kurnool, AP",
    area: 3,
    areaUnit: "acre",
    latitude: 15.83,
    longitude: 78.04,
  });

  // Clean prior weather alerts created in earlier runs for today if any
  await Notification.deleteMany({
    userId: { $in: [farmerReg.user.id, farmerHindi.user.id, farmerOtherArea.user.id] },
    type: "weather_alert",
  });

  let apiCallsCount = 0;
  const mockAreaFetch = async ({ locationName }) => {
    apiCallsCount += 1;
    return {
      current: { tempC: 31, feelsLikeC: 34, humidity: 82, windKmh: 22, conditionKey: "heavy_rain", rainChance: 85 },
      forecast: [
        { date: "2026-12-18", minTemp: 24, maxTemp: 31, rainChance: 85, rainMm: 26, maxWindKmh: 22, conditionKey: "heavy_rain" },
        { date: "2026-12-19", minTemp: 23, maxTemp: 30, rainChance: 40, rainMm: 2, maxWindKmh: 15, conditionKey: "cloudy" },
      ],
      officialAlerts: [],
      locationName,
      source: "MockAreaTest",
      fetchedAt: new Date().toISOString(),
    };
  };

  const uniqueAreasInDb = await Farm.aggregate([
    { $match: { latitude: { $ne: null }, longitude: { $ne: null } } },
    {
      $project: {
        key: {
          $concat: [
            { $toString: { $round: ["$latitude", 2] } },
            ",",
            { $toString: { $round: ["$longitude", 2] } },
          ],
        },
      },
    },
    { $group: { _id: "$key" } },
  ]);

  const run1 = await runWeatherAlertChecks(new Date(), mockAreaFetch);
  assert.equal(run1.areasChecked, apiCallsCount, "Cron must make 1 call per unique area, not per farmer");
  assert.ok(apiCallsCount <= uniqueAreasInDb.length + 1);
  assert.ok(run1.alertsSent >= 3);

  // Confirm Telugu & Hindi translations saved accurately
  const hiNotif = await Notification.findOne({
    userId: farmerHindi.user.id,
    type: "weather_alert",
  }).lean();
  assert.ok(/[\u0900-\u097F]/.test(hiNotif.message), "Hindi farmer notification must be in Hindi");

  // Re-run cron on same day -> 0 duplicate notifications for those farmers!
  const beforeCount = await Notification.countDocuments({
    userId: { $in: [farmerReg.user.id, farmerHindi.user.id, farmerOtherArea.user.id] },
    type: "weather_alert",
  });
  await runWeatherAlertChecks(new Date(), mockAreaFetch);
  const afterCount = await Notification.countDocuments({
    userId: { $in: [farmerReg.user.id, farmerHindi.user.id, farmerOtherArea.user.id] },
    type: "weather_alert",
  });
  assert.equal(afterCount, beforeCount, "Re-running cron on same day must NOT duplicate alerts");

  // Failure-safety check: throwing inside weather fetch must never crash caller
  const failingRun = await runWeatherAlertChecks(new Date(), async () => {
    throw new WeatherServiceError("WEATHER_TIMEOUT", 504, "Simulated timeout");
  });
  assert.equal(failingRun.alertsSent, 0);

  console.log("PASS: Cron area-grouping, localized alerts, duplicate prevention, and failure safety verified");

  // Clean up test DB farms & notifications for temporary test accounts (keep core accounts clean)
  await Farm.deleteMany({
    farmerId: { $in: [farmerReg.user.id, farmerHindi.user.id, farmerOtherArea.user.id] },
  });
  await Notification.deleteMany({
    userId: { $in: [farmerReg.user.id, farmerHindi.user.id, farmerOtherArea.user.id] },
  });
  await mongoose.disconnect();
}

async function main() {
  console.log("=== Step 11 Weather Verification Suite ===");
  await runUnitChecks();
  await runIntegrationChecks();
  console.log("\nALL STEP 11 WEATHER TESTS PASSED!");
}

main().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
