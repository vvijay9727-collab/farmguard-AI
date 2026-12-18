import Crop from "../models/Crop.js";
import Farm from "../models/Farm.js";
import { validateCropInput } from "../utils/farmCropValidation.js";
import { ensureDatabaseReady, findOwnedDocument } from "../utils/ownership.js";
import { bumpVersion, checkBaseVersion } from "../utils/versionConflict.js";

const FARM_POPULATE = { path: "farmId", select: "farmName location" };

export async function createCrop(req, res) {
  if (!ensureDatabaseReady(res)) return;

  const validation = validateCropInput(req.body, { partial: false });
  if (!validation.valid) {
    return res.status(400).json({
      error: validation.errors[0],
      errors: validation.errors,
    });
  }

  try {
    if (validation.data.farmId) {
      const ownedFarm = await findOwnedDocument(
        Farm,
        validation.data.farmId,
        req.user._id,
        res,
        "Farm"
      );
      if (!ownedFarm) return;
    }

    const crop = await Crop.create({
      farmerId: req.user._id,
      ...validation.data,
    });
    await crop.populate(FARM_POPULATE);

    return res.status(201).json({ crop: crop.toSafeJSON() });
  } catch (err) {
    if (err.name === "ValidationError") {
      const msg = Object.values(err.errors)[0]?.message || "Invalid crop data.";
      return res.status(400).json({ error: msg });
    }
    return res.status(500).json({ error: "Could not save crop." });
  }
}

export async function listMyCrops(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const filter = { farmerId: req.user._id };
    if (req.query.status === "growing" || req.query.status === "harvested") {
      filter.status = req.query.status;
    }

    const crops = await Crop.find(filter)
      .populate(FARM_POPULATE)
      .sort({ createdAt: -1 });

    return res.status(200).json({
      crops: crops.map((crop) => crop.toSafeJSON()),
    });
  } catch {
    return res.status(500).json({ error: "Could not load crops." });
  }
}

export async function getMyCrop(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const crop = await findOwnedDocument(
      Crop,
      req.params.id,
      req.user._id,
      res,
      "Crop",
      FARM_POPULATE
    );
    if (!crop) return;

    return res.status(200).json({ crop: crop.toSafeJSON() });
  } catch {
    return res.status(500).json({ error: "Could not load crop details." });
  }
}

export async function updateMyCrop(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const crop = await findOwnedDocument(
      Crop,
      req.params.id,
      req.user._id,
      res,
      "Crop",
      FARM_POPULATE
    );
    if (!crop) return;

    if (!checkBaseVersion(crop, req, res, crop.toSafeJSON())) {
      return;
    }

    const validation = validateCropInput(req.body, {
      partial: true,
      existingCrop: crop,
    });
    if (!validation.valid) {
      return res.status(400).json({
        error: validation.errors[0],
        errors: validation.errors,
      });
    }

    if (validation.data.farmId) {
      const ownedFarm = await findOwnedDocument(
        Farm,
        validation.data.farmId,
        req.user._id,
        res,
        "Farm"
      );
      if (!ownedFarm) return;
    }

    Object.assign(crop, validation.data);
    bumpVersion(crop);
    await crop.save();
    await crop.populate(FARM_POPULATE);

    return res.status(200).json({ crop: crop.toSafeJSON() });
  } catch (err) {
    if (err.name === "ValidationError") {
      const msg = Object.values(err.errors)[0]?.message || "Invalid crop data.";
      return res.status(400).json({ error: msg });
    }
    return res.status(500).json({ error: "Could not update crop." });
  }
}

export async function deleteMyCrop(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const crop = await findOwnedDocument(
      Crop,
      req.params.id,
      req.user._id,
      res,
      "Crop",
      FARM_POPULATE
    );
    if (!crop) return;

    if (!checkBaseVersion(crop, req, res, crop.toSafeJSON())) {
      return;
    }

    await crop.deleteOne();
    return res.status(200).json({
      deleted: true,
      id: crop._id.toString(),
    });
  } catch {
    return res.status(500).json({ error: "Could not delete crop." });
  }
}
