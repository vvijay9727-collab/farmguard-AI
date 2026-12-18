import mongoose from "mongoose";
import { ALLOWED_AREA_UNITS } from "../models/Farm.js";
import { ALLOWED_CROP_STATUSES } from "../models/Crop.js";

function parseValidDate(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date;
}

export function validateFarmInput(body = {}, { partial = false } = {}) {
  const errors = [];
  const data = {};

  if (!partial || "farmName" in body) {
    const farmName = typeof body.farmName === "string" ? body.farmName.trim() : "";
    if (farmName.length < 2 || farmName.length > 120) {
      errors.push("Farm name must be between 2 and 120 characters.");
    } else {
      data.farmName = farmName;
    }
  }

  if (!partial || "location" in body) {
    const location = typeof body.location === "string" ? body.location.trim() : "";
    if (location.length < 2 || location.length > 150) {
      errors.push("Farm location must be between 2 and 150 characters.");
    } else {
      data.location = location;
    }
  }

  if (!partial || "area" in body) {
    const area = Number(body.area);
    if (!Number.isFinite(area) || area <= 0) {
      errors.push("Farm area must be a number greater than 0.");
    } else {
      data.area = area;
    }
  }

  if (!partial || "areaUnit" in body) {
    const areaUnit =
      typeof body.areaUnit === "string"
        ? body.areaUnit.trim().toLowerCase()
        : partial
          ? ""
          : "acre";
    if (!ALLOWED_AREA_UNITS.includes(areaUnit)) {
      errors.push("Area unit must be 'acre' or 'hectare'.");
    } else {
      data.areaUnit = areaUnit;
    }
  }

  const hasLat = "latitude" in body && body.latitude !== "" && body.latitude !== null && body.latitude !== undefined;
  const hasLon = "longitude" in body && body.longitude !== "" && body.longitude !== null && body.longitude !== undefined;

  if (hasLat !== hasLon) {
    errors.push("Both latitude and longitude must be provided together.");
  } else if (hasLat && hasLon) {
    const lat = Number(body.latitude);
    const lon = Number(body.longitude);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      errors.push("Latitude must be between -90 and 90.");
    } else if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
      errors.push("Longitude must be between -180 and 180.");
    } else {
      data.latitude = Number(lat.toFixed(4));
      data.longitude = Number(lon.toFixed(4));
    }
  } else if ("latitude" in body && body.latitude === null && "longitude" in body && body.longitude === null) {
    data.latitude = null;
    data.longitude = null;
  }

  if (partial && Object.keys(data).length === 0 && errors.length === 0) {
    errors.push("Please provide at least one field to update.");
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }
  return { valid: true, data };
}

export function validateCropInput(
  body = {},
  { partial = false, existingCrop = null } = {}
) {
  const errors = [];
  const data = {};

  if (!partial || "cropName" in body) {
    const cropName = typeof body.cropName === "string" ? body.cropName.trim() : "";
    if (cropName.length < 2 || cropName.length > 100) {
      errors.push("Crop name must be between 2 and 100 characters.");
    } else {
      data.cropName = cropName;
    }
  }

  if ("variety" in body) {
    const variety = typeof body.variety === "string" ? body.variety.trim() : "";
    if (variety.length > 100) {
      errors.push("Variety cannot exceed 100 characters.");
    } else {
      data.variety = variety;
    }
  } else if (!partial) {
    data.variety = "";
  }

  if ("farmId" in body) {
    if (body.farmId === null || body.farmId === "") {
      data.farmId = null;
    } else if (
      typeof body.farmId !== "string" ||
      !mongoose.Types.ObjectId.isValid(body.farmId)
    ) {
      errors.push("Selected farm ID is invalid.");
    } else {
      data.farmId = body.farmId;
    }
  }

  let effectivePlantingDate = existingCrop?.plantingDate
    ? new Date(existingCrop.plantingDate)
    : null;
  let effectiveHarvestDate = existingCrop?.expectedHarvestDate
    ? new Date(existingCrop.expectedHarvestDate)
    : null;

  if (!partial || "plantingDate" in body) {
    const parsed = parseValidDate(body.plantingDate);
    if (!parsed) {
      errors.push("Please enter a valid planting date.");
    } else {
      data.plantingDate = parsed;
      effectivePlantingDate = parsed;
    }
  }

  if (!partial || "expectedHarvestDate" in body) {
    const parsed = parseValidDate(body.expectedHarvestDate);
    if (!parsed) {
      errors.push("Please enter a valid expected harvest date.");
    } else {
      data.expectedHarvestDate = parsed;
      effectiveHarvestDate = parsed;
    }
  }

  if (
    effectivePlantingDate &&
    effectiveHarvestDate &&
    effectiveHarvestDate.getTime() <= effectivePlantingDate.getTime()
  ) {
    errors.push("Expected harvest date must be after the planting date.");
  }

  if (!partial || "status" in body) {
    const status =
      typeof body.status === "string"
        ? body.status.trim().toLowerCase()
        : partial
          ? ""
          : "growing";
    if (!ALLOWED_CROP_STATUSES.includes(status)) {
      errors.push("Crop status must be 'growing' or 'harvested'.");
    } else {
      data.status = status;
    }
  }

  if ("notes" in body) {
    const notes = typeof body.notes === "string" ? body.notes.trim() : "";
    if (notes.length > 500) {
      errors.push("Notes cannot exceed 500 characters.");
    } else {
      data.notes = notes;
    }
  } else if (!partial) {
    data.notes = "";
  }

  if (partial && Object.keys(data).length === 0 && errors.length === 0) {
    errors.push("Please provide at least one field to update.");
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }
  return { valid: true, data };
}
