import Farm from "../models/Farm.js";
import Crop from "../models/Crop.js";
import { validateFarmInput } from "../utils/farmCropValidation.js";
import { ensureDatabaseReady, findOwnedDocument } from "../utils/ownership.js";
import { geocodeLocation } from "../services/weatherService.js";
import { bumpVersion, checkBaseVersion } from "../utils/versionConflict.js";

export async function createFarm(req, res) {
  if (!ensureDatabaseReady(res)) return;

  const validation = validateFarmInput(req.body, { partial: false });
  if (!validation.valid) {
    return res.status(400).json({
      error: validation.errors[0],
      errors: validation.errors,
    });
  }

  try {
    const farmData = { ...validation.data };
    let geocodingStatus = "manual";

    if (farmData.latitude == null || farmData.longitude == null) {
      const geo = await geocodeLocation(farmData.location);
      if (geo) {
        farmData.latitude = geo.latitude;
        farmData.longitude = geo.longitude;
        geocodingStatus = "matched";
      } else {
        farmData.latitude = null;
        farmData.longitude = null;
        geocodingStatus = "not_found";
      }
    }

    const farm = await Farm.create({
      farmerId: req.user._id,
      ...farmData,
    });
    return res.status(201).json({
      farm: farm.toSafeJSON(),
      geocodingStatus,
    });
  } catch (err) {
    if (err.name === "ValidationError") {
      const msg = Object.values(err.errors)[0]?.message || "Invalid farm data.";
      return res.status(400).json({ error: msg });
    }
    return res.status(500).json({ error: "Could not save farm." });
  }
}

export async function listMyFarms(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const farms = await Farm.find({ farmerId: req.user._id }).sort({
      createdAt: -1,
    });
    return res.status(200).json({
      farms: farms.map((farm) => farm.toSafeJSON()),
    });
  } catch {
    return res.status(500).json({ error: "Could not load farms." });
  }
}

export async function getMyFarm(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const farm = await findOwnedDocument(
      Farm,
      req.params.id,
      req.user._id,
      res,
      "Farm"
    );
    if (!farm) return;
    return res.status(200).json({ farm: farm.toSafeJSON() });
  } catch {
    return res.status(500).json({ error: "Could not load farm details." });
  }
}

export async function updateMyFarm(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const farm = await findOwnedDocument(
      Farm,
      req.params.id,
      req.user._id,
      res,
      "Farm"
    );
    if (!farm) return;

    if (!checkBaseVersion(farm, req, res, farm.toSafeJSON())) {
      return;
    }

    const validation = validateFarmInput(req.body, { partial: true });
    if (!validation.valid) {
      return res.status(400).json({
        error: validation.errors[0],
        errors: validation.errors,
      });
    }

    const updates = { ...validation.data };
    const locationChanged = "location" in updates && updates.location !== farm.location;
    const explicitCoords =
      "latitude" in updates &&
      "longitude" in updates &&
      updates.latitude !== null &&
      updates.longitude !== null;

    let geocodingStatus = explicitCoords ? "manual" : "unchanged";

    if (!explicitCoords && (locationChanged || farm.latitude == null || farm.longitude == null)) {
      const targetLoc = updates.location || farm.location;
      const geo = await geocodeLocation(targetLoc);
      if (geo) {
        updates.latitude = geo.latitude;
        updates.longitude = geo.longitude;
        geocodingStatus = "matched";
      } else if (locationChanged) {
        updates.latitude = null;
        updates.longitude = null;
        geocodingStatus = "not_found";
      } else {
        geocodingStatus = "not_found";
      }
    }

    Object.assign(farm, updates);
    bumpVersion(farm);
    await farm.save();

    return res.status(200).json({
      farm: farm.toSafeJSON(),
      geocodingStatus,
    });
  } catch (err) {
    if (err.name === "ValidationError") {
      const msg = Object.values(err.errors)[0]?.message || "Invalid farm data.";
      return res.status(400).json({ error: msg });
    }
    return res.status(500).json({ error: "Could not update farm." });
  }
}

export async function deleteMyFarm(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const farm = await findOwnedDocument(
      Farm,
      req.params.id,
      req.user._id,
      res,
      "Farm"
    );
    if (!farm) return;

    // Never silently delete crops linked to this farm.
    const linkedCropsCount = await Crop.countDocuments({
      farmId: farm._id,
      farmerId: req.user._id,
    });
    if (linkedCropsCount > 0) {
      return res.status(409).json({
        error:
          "Cannot delete this farm because it still has crops linked to it. Please remove or unlink those crops first.",
        linkedCropsCount,
      });
    }

    await farm.deleteOne();
    return res.status(200).json({
      deleted: true,
      id: farm._id.toString(),
    });
  } catch {
    return res.status(500).json({ error: "Could not delete farm." });
  }
}
