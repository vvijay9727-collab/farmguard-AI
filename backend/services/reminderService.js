import cron from "node-cron";
import mongoose from "mongoose";
import Crop from "../models/Crop.js";
import Farm from "../models/Farm.js";
import Notification from "../models/Notification.js";
import Order from "../models/Order.js";
import BuyerRequirement from "../models/BuyerRequirement.js";
import { notify } from "./notificationService.js";
import {
  fetchWeatherForCoordinates,
  generateForecastWarnings,
  roundCoordKey,
} from "./weatherService.js";

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

let scheduledJob = null;
let weatherAlertJob = null;

export async function expireOverdueRequirements(now = new Date()) {
  if (mongoose.connection.readyState !== 1) return 0;
  try {
    const result = await BuyerRequirement.updateMany(
      { status: "open", expiresAt: { $lte: now } },
      { $set: { status: "closed" } }
    );
    return result.modifiedCount || 0;
  } catch {
    return 0;
  }
}

/**
 * Checks for upcoming crop harvests (next 3 days) and confirmed order collections
 * (next 24 hours). Uses atomic conditional updates so each reminder is sent at most once.
 */
export async function runReminderChecks(now = new Date()) {
  if (mongoose.connection.readyState !== 1) {
    return { harvestSent: 0, collectionSent: 0, expiredRequirements: 0 };
  }

  let harvestSent = 0;
  let collectionSent = 0;
  const expiredRequirements = await expireOverdueRequirements(now);

  try {
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const harvestCutoff = new Date(now.getTime() + THREE_DAYS_MS);

    const upcomingCrops = await Crop.find({
      status: "growing",
      expectedHarvestDate: { $gte: startOfToday, $lte: harvestCutoff },
    });

    for (const crop of upcomingCrops) {
      const claimed = await Crop.findOneAndUpdate(
        {
          _id: crop._id,
          status: "growing",
          harvestReminderSentForDate: { $ne: crop.expectedHarvestDate },
        },
        {
          $set: { harvestReminderSentForDate: crop.expectedHarvestDate },
        },
        { new: true }
      );

      if (claimed) {
        await notify(
          claimed.farmerId,
          "harvest_reminder",
          {
            cropId: claimed._id.toString(),
            cropName: claimed.cropName,
            harvestDate: claimed.expectedHarvestDate,
          },
          { link: "/farmer/crops" }
        );
        harvestSent += 1;
      }
    }

    const collectionCutoff = new Date(now.getTime() + ONE_DAY_MS);
    const upcomingOrders = await Order.find({
      status: { $in: ["accepted", "collection_scheduled", "ready_for_pickup"] },
      "collectionDetails.confirmedBy": { $ne: null },
      "collectionDetails.scheduledAt": {
        $gte: now,
        $lte: collectionCutoff,
      },
      collectionReminderSentAt: null,
    });

    for (const order of upcomingOrders) {
      const claimed = await Order.findOneAndUpdate(
        {
          _id: order._id,
          collectionReminderSentAt: null,
        },
        {
          $set: { collectionReminderSentAt: now },
        },
        { new: true }
      );

      if (claimed) {
        const params = {
          orderId: claimed._id.toString(),
          productName: claimed.productName,
          collectionDate: claimed.collectionDetails?.scheduledAt,
        };
        await Promise.all([
          notify(claimed.farmerId, "collection_reminder", params, {
            link: `/farmer/orders/${claimed._id}`,
          }),
          notify(claimed.buyerId, "collection_reminder", params, {
            link: `/buyer/orders/${claimed._id}`,
          }),
        ]);
        collectionSent += 1;
      }
    }
  } catch (err) {
    console.error("[Reminders] Error running reminder job:", err.message);
  }

  return { harvestSent, collectionSent, expiredRequirements };
}

/**
 * Checks forecast warnings for the next 24 hours grouped by rounded area coordinates
 * (1 API/cache call per area), creating at most 1 notification per farmer per warning type per day.
 * Never crashes the server on provider or DB errors.
 */
export async function runWeatherAlertChecks(
  now = new Date(),
  fetchWeatherFn = fetchWeatherForCoordinates
) {
  if (mongoose.connection.readyState !== 1) {
    return { areasChecked: 0, alertsSent: 0 };
  }

  let areasChecked = 0;
  let alertsSent = 0;

  try {
    const farms = await Farm.find({
      latitude: { $ne: null },
      longitude: { $ne: null },
    })
      .select("farmerId location latitude longitude")
      .lean();

    if (farms.length === 0) {
      return { areasChecked: 0, alertsSent: 0 };
    }

    // Group farms by rounded coordinates so we make at most one weather call per area
    const areaMap = new Map();
    for (const farm of farms) {
      if (!Number.isFinite(Number(farm.latitude)) || !Number.isFinite(Number(farm.longitude))) {
        continue;
      }
      const key = roundCoordKey(farm.latitude, farm.longitude);
      if (!areaMap.has(key)) {
        areaMap.set(key, {
          latitude: farm.latitude,
          longitude: farm.longitude,
          locationName: farm.location,
          farmers: new Map(),
        });
      }
      const area = areaMap.get(key);
      const farmerKey = farm.farmerId.toString();
      if (!area.farmers.has(farmerKey)) {
        area.farmers.set(farmerKey, {
          farmerId: farm.farmerId,
          locationName: farm.location,
        });
      }
    }

    const todayKey = new Date(now).toISOString().slice(0, 10);

    for (const area of areaMap.values()) {
      try {
        areasChecked += 1;
        const weather = await fetchWeatherFn({
          latitude: area.latitude,
          longitude: area.longitude,
          locationName: area.locationName,
          nowMs: now.getTime(),
        });

        // Do not generate scheduled weather alerts from stale (>cache TTL) data if marked stale, or check warnings next 24h
        const warnings = generateForecastWarnings(weather.current, weather.forecast);
        const next24hWarnings = warnings.filter(
          (w) => w.dayIndex === 0 || w.dayIndex === 1
        );

        if (next24hWarnings.length === 0) continue;

        // Deduplicate multiple warnings of the same type within that 24h window per area
        const byType = new Map();
        for (const w of next24hWarnings) {
          if (!byType.has(w.type)) {
            byType.set(w.type, w);
          }
        }

        for (const { farmerId, locationName } of area.farmers.values()) {
          for (const warn of byType.values()) {
            const alreadySent = await Notification.exists({
              userId: farmerId,
              type: "weather_alert",
              "params.warningType": warn.type,
              "params.dateKey": todayKey,
            });
            if (alreadySent) continue;

            const created = await notify(
              farmerId,
              "weather_alert",
              {
                warningType: warn.type,
                level: warn.level,
                value: warn.value,
                day: warn.day,
                dateKey: todayKey,
                locationName: locationName || weather.locationName || "",
              },
              { link: "/farmer/weather" }
            );
            if (created) alertsSent += 1;
          }
        }
      } catch (areaErr) {
        console.error(
          "[WeatherAlerts] Failed checking area:",
          areaErr?.errorCode || areaErr?.message || "Unknown error"
        );
      }
    }
  } catch (err) {
    console.error("[WeatherAlerts] Error running weather alert job:", err.message);
  }

  return { areasChecked, alertsSent };
}

export function startReminderScheduler() {
  if (!scheduledJob) {
    // Lightweight hourly job (minute 0 of every hour)
    scheduledJob = cron.schedule("0 * * * *", () => {
      runReminderChecks();
    });
  }

  if (!weatherAlertJob) {
    // Lightweight scheduled weather check every 4 hours
    weatherAlertJob = cron.schedule("0 */4 * * *", () => {
      runWeatherAlertChecks();
    });
  }

  return scheduledJob;
}
