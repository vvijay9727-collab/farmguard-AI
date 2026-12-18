import mongoose from "mongoose";
import {
  ALLOWED_AVAILABILITY,
  ALLOWED_CATEGORIES,
  ALLOWED_UNITS,
} from "../models/Product.js";

function parseValidDate(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

export function validateProductInput(
  body = {},
  { partial = false, allowMissingFromCrop = false } = {}
) {
  const errors = [];
  const data = {};

  if (!partial || "productName" in body) {
    const productName =
      typeof body.productName === "string" ? body.productName.trim() : "";
    if (productName) {
      if (productName.length < 2 || productName.length > 120) {
        errors.push("Product name must be between 2 and 120 characters.");
      } else {
        data.productName = productName;
      }
    } else if (!partial && !allowMissingFromCrop) {
      errors.push("Product name is required.");
    } else if (partial && "productName" in body) {
      errors.push("Product name must be between 2 and 120 characters.");
    }
  }

  if (!partial || "category" in body) {
    const category =
      typeof body.category === "string"
        ? body.category.trim().toLowerCase()
        : partial
          ? ""
          : "grains";
    if (!ALLOWED_CATEGORIES.includes(category)) {
      errors.push("Please select a valid product category.");
    } else {
      data.category = category;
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

  if ("description" in body) {
    const description =
      typeof body.description === "string" ? body.description.trim() : "";
    if (description.length > 600) {
      errors.push("Description cannot exceed 600 characters.");
    } else {
      data.description = description;
    }
  } else if (!partial) {
    data.description = "";
  }

  if (!partial || "quantity" in body) {
    const quantity = Number(body.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      errors.push("Quantity must be greater than 0.");
    } else {
      data.quantity = quantity;
    }
  }

  if (!partial || "unit" in body) {
    const unit =
      typeof body.unit === "string"
        ? body.unit.trim().toLowerCase()
        : partial
          ? ""
          : "quintal";
    if (!ALLOWED_UNITS.includes(unit)) {
      errors.push("Unit must be 'kg', 'quintal', or 'tonne'.");
    } else {
      data.unit = unit;
    }
  }

  if (!partial || "pricePerUnit" in body) {
    const pricePerUnit = Number(body.pricePerUnit);
    if (!Number.isFinite(pricePerUnit) || pricePerUnit <= 0) {
      errors.push("Price per unit must be greater than 0.");
    } else {
      data.pricePerUnit = pricePerUnit;
    }
  }

  if ("quality" in body) {
    const quality = typeof body.quality === "string" ? body.quality.trim() : "";
    if (quality.length > 80) {
      errors.push("Quality or grade cannot exceed 80 characters.");
    } else {
      data.quality = quality;
    }
  } else if (!partial) {
    data.quality = "";
  }

  if (!partial || "harvestDate" in body) {
    const hasInput =
      body.harvestDate !== undefined &&
      body.harvestDate !== null &&
      String(body.harvestDate).trim() !== "";
    if (hasInput) {
      const parsed = parseValidDate(body.harvestDate);
      if (!parsed) {
        errors.push("Please enter a valid harvest date.");
      } else {
        data.harvestDate = parsed;
      }
    } else if (!partial && !allowMissingFromCrop) {
      errors.push("Harvest date is required.");
    } else if (partial && "harvestDate" in body) {
      errors.push("Please enter a valid harvest date.");
    }
  }

  if (!partial || "location" in body) {
    const location = typeof body.location === "string" ? body.location.trim() : "";
    if (location.length < 2 || location.length > 150) {
      errors.push("Location must be between 2 and 150 characters.");
    } else {
      data.location = location;
    }
  }

  if (!partial || "availability" in body) {
    const availability =
      typeof body.availability === "string"
        ? body.availability.trim().toLowerCase()
        : partial
          ? ""
          : "available";
    if (!ALLOWED_AVAILABILITY.includes(availability)) {
      errors.push("Invalid availability status.");
    } else {
      data.availability = availability;
    }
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

  if ("cropId" in body) {
    if (body.cropId === null || body.cropId === "") {
      data.cropId = null;
    } else if (
      typeof body.cropId !== "string" ||
      !mongoose.Types.ObjectId.isValid(body.cropId)
    ) {
      errors.push("Selected crop ID is invalid.");
    } else {
      data.cropId = body.cropId;
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }
  return { valid: true, data };
}
