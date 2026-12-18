import Farm from "../models/Farm.js";
import Crop from "../models/Crop.js";
import { ensureDatabaseReady, findOwnedDocument } from "../utils/ownership.js";
import {
  fetchWeatherForCoordinates,
  generateFarmingSuggestions,
  generateForecastWarnings,
  geocodeLocation,
  WeatherServiceError,
} from "../services/weatherService.js";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

async function resolveFarmAndWeather(req, res) {
  const farmerId = req.user._id;
  const allFarms = await Farm.find({ farmerId }).sort({ createdAt: 1 });

  const farmSummaries = allFarms.map((f) => ({
    id: f._id.toString(),
    farmName: f.farmName,
    location: f.location,
    latitude: f.latitude ?? null,
    longitude: f.longitude ?? null,
    hasCoordinates: f.latitude != null && f.longitude != null,
  }));

  if (allFarms.length === 0) {
    res.status(400).json({
      error: "Please add your farm location first to view local weather.",
      errorCode: "NO_LOCATION_SAVED",
      farms: [],
    });
    return null;
  }

  let selectedFarm = null;
  if (req.query.farmId) {
    selectedFarm = await findOwnedDocument(
      Farm,
      String(req.query.farmId),
      farmerId,
      res,
      "Farm"
    );
    if (!selectedFarm) return null;
  } else {
    selectedFarm =
      allFarms.find((f) => f.latitude != null && f.longitude != null) || allFarms[0];
  }

  // Opportunistically geocode legacy farms that saved text location without coordinates
  if ((selectedFarm.latitude == null || selectedFarm.longitude == null) && selectedFarm.location) {
    const geo = await geocodeLocation(selectedFarm.location);
    if (geo) {
      selectedFarm.latitude = geo.latitude;
      selectedFarm.longitude = geo.longitude;
      await selectedFarm.save();
      const match = farmSummaries.find((s) => s.id === selectedFarm._id.toString());
      if (match) {
        match.latitude = geo.latitude;
        match.longitude = geo.longitude;
        match.hasCoordinates = true;
      }
    }
  }

  if (selectedFarm.latitude == null || selectedFarm.longitude == null) {
    res.status(400).json({
      error:
        "No coordinates found for this farm location. Edit your farm with a nearby town or use current GPS location.",
      errorCode: "NO_LOCATION_SAVED",
      farms: farmSummaries,
      selectedFarm: selectedFarm.toSafeJSON(),
    });
    return null;
  }

  const forceRefresh = req.query.refresh === "true" || req.query.refresh === "1";

  const weatherData = await fetchWeatherForCoordinates({
    latitude: selectedFarm.latitude,
    longitude: selectedFarm.longitude,
    locationName: selectedFarm.location,
    forceRefresh,
  });

  const now = new Date();
  const harvestWindowEnd = new Date(now.getTime() + SEVEN_DAYS_MS);
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);

  const upcomingCrops = await Crop.find({
    farmerId,
    status: "growing",
    expectedHarvestDate: { $gte: startOfToday, $lte: harvestWindowEnd },
  })
    .select("cropName expectedHarvestDate farmId")
    .lean();

  const relevantCrops = upcomingCrops.filter(
    (c) => !c.farmId || c.farmId.toString() === selectedFarm._id.toString()
  );

  const warnings = generateForecastWarnings(weatherData.current, weatherData.forecast);
  const suggestions = generateFarmingSuggestions({
    current: weatherData.current,
    dailyForecast: weatherData.forecast,
    upcomingCrops: relevantCrops,
  });

  return {
    selectedFarm: selectedFarm.toSafeJSON(),
    farms: farmSummaries,
    weatherData,
    warnings,
    suggestions,
  };
}

/**
 * GET /api/weather
 * Combined current weather + 5-day forecast + forecast warnings + rule-based suggestions.
 */
export async function getCombinedWeather(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const resolved = await resolveFarmAndWeather(req, res);
    if (!resolved) return;

    const { selectedFarm, farms, weatherData, warnings, suggestions } = resolved;
    return res.status(200).json({
      selectedFarm,
      farms,
      current: weatherData.current,
      forecast: weatherData.forecast,
      warnings,
      officialAlerts: weatherData.officialAlerts || [],
      suggestions,
      fetchedAt: weatherData.fetchedAt,
      locationName: weatherData.locationName,
      source: weatherData.source,
      stale: Boolean(weatherData.stale),
      staleAgeMinutes: weatherData.staleAgeMinutes || 0,
    });
  } catch (err) {
    if (err instanceof WeatherServiceError) {
      return res.status(err.httpStatus).json({
        error: err.message,
        errorCode: err.errorCode,
      });
    }
    console.error("[WeatherController] Combined weather error:", err?.name || "Error");
    return res.status(502).json({
      error: "Could not load weather information.",
      errorCode: "WEATHER_PROVIDER_ERROR",
    });
  }
}

/**
 * GET /api/weather/current
 */
export async function getCurrentWeather(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const resolved = await resolveFarmAndWeather(req, res);
    if (!resolved) return;

    const { selectedFarm, farms, weatherData } = resolved;
    return res.status(200).json({
      selectedFarm,
      farms,
      current: weatherData.current,
      fetchedAt: weatherData.fetchedAt,
      locationName: weatherData.locationName,
      source: weatherData.source,
      stale: Boolean(weatherData.stale),
      staleAgeMinutes: weatherData.staleAgeMinutes || 0,
    });
  } catch (err) {
    if (err instanceof WeatherServiceError) {
      return res.status(err.httpStatus).json({
        error: err.message,
        errorCode: err.errorCode,
      });
    }
    return res.status(502).json({
      error: "Could not load current weather.",
      errorCode: "WEATHER_PROVIDER_ERROR",
    });
  }
}

/**
 * GET /api/weather/forecast
 */
export async function getForecastWeather(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const resolved = await resolveFarmAndWeather(req, res);
    if (!resolved) return;

    const { selectedFarm, farms, weatherData, warnings, suggestions } = resolved;
    return res.status(200).json({
      selectedFarm,
      farms,
      forecast: weatherData.forecast,
      warnings,
      officialAlerts: weatherData.officialAlerts || [],
      suggestions,
      fetchedAt: weatherData.fetchedAt,
      locationName: weatherData.locationName,
      source: weatherData.source,
      stale: Boolean(weatherData.stale),
      staleAgeMinutes: weatherData.staleAgeMinutes || 0,
    });
  } catch (err) {
    if (err instanceof WeatherServiceError) {
      return res.status(err.httpStatus).json({
        error: err.message,
        errorCode: err.errorCode,
      });
    }
    return res.status(502).json({
      error: "Could not load 5-day forecast.",
      errorCode: "WEATHER_PROVIDER_ERROR",
    });
  }
}
