import mongoose from "mongoose";
import { ALLOWED_CATEGORIES, ALLOWED_UNITS } from "../models/Product.js";

const DEFAULT_EXPIRY_DAYS = 14;

export function validateBuyerRequirementInput(body = {}, { partial = false } = {}) {
  const errors = [];
  const data = {};

  if (!partial || body.productName !== undefined) {
    const productName =
      typeof body.productName === "string" ? body.productName.trim() : "";
    if (!productName || productName.length < 2 || productName.length > 120) {
      errors.push("Crop / product name must be between 2 and 120 characters.");
    } else {
      data.productName = productName;
    }
  }

  if (!partial || body.category !== undefined) {
    const category =
      typeof body.category === "string" && body.category.trim() !== ""
        ? body.category.trim()
        : "grains";
    if (!ALLOWED_CATEGORIES.includes(category)) {
      errors.push("Please select a valid category.");
    } else {
      data.category = category;
    }
  }

  if (!partial || body.quantity !== undefined) {
    const quantity = Number(body.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      errors.push("Quantity must be greater than 0.");
    } else {
      data.quantity = Math.round(quantity * 100) / 100;
    }
  }

  if (!partial || body.unit !== undefined) {
    const unit = typeof body.unit === "string" ? body.unit.trim() : "";
    if (!ALLOWED_UNITS.includes(unit)) {
      errors.push("Unit must be kg, quintal, or tonne.");
    } else {
      data.unit = unit;
    }
  }

  if (body.maxPricePerUnit !== undefined) {
    if (body.maxPricePerUnit === null || body.maxPricePerUnit === "") {
      data.maxPricePerUnit = null;
    } else {
      const maxPrice = Number(body.maxPricePerUnit);
      if (!Number.isFinite(maxPrice) || maxPrice <= 0) {
        errors.push("Maximum price per unit must be greater than 0.");
      } else {
        data.maxPricePerUnit = Math.round(maxPrice * 100) / 100;
      }
    }
  }

  if (body.qualityNote !== undefined) {
    const qualityNote =
      typeof body.qualityNote === "string" ? body.qualityNote.trim() : "";
    if (qualityNote.length > 200) {
      errors.push("Quality note cannot exceed 200 characters.");
    } else {
      data.qualityNote = qualityNote;
    }
  }

  if (body.neededBy !== undefined) {
    if (!body.neededBy) {
      data.neededBy = null;
    } else {
      const dt = new Date(body.neededBy);
      if (Number.isNaN(dt.getTime())) {
        errors.push("Please provide a valid needed-by date.");
      } else {
        data.neededBy = dt;
      }
    }
  }

  if (!partial || body.location !== undefined) {
    const location =
      typeof body.location === "string" ? body.location.trim() : "";
    if (!location || location.length < 2 || location.length > 120) {
      errors.push("Location must be between 2 and 120 characters.");
    } else {
      data.location = location;
    }
  }

  if (body.notes !== undefined) {
    const notes = typeof body.notes === "string" ? body.notes.trim() : "";
    if (notes.length > 500) {
      errors.push("Notes cannot exceed 500 characters.");
    } else {
      data.notes = notes;
    }
  }

  if (!partial || body.expiresAt !== undefined) {
    if (body.expiresAt === undefined || body.expiresAt === null || body.expiresAt === "") {
      if (!partial) {
        data.expiresAt = new Date(
          Date.now() + DEFAULT_EXPIRY_DAYS * 24 * 60 * 60 * 1000
        );
      }
    } else {
      const exp = new Date(body.expiresAt);
      if (Number.isNaN(exp.getTime())) {
        errors.push("Please provide a valid expiry date.");
      } else if (exp.getTime() <= Date.now()) {
        errors.push("Expiry date must be in the future.");
      } else {
        data.expiresAt = exp;
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    data,
  };
}

export function validateRequirementResponseInput(body = {}) {
  const errors = [];
  const data = {};

  const productId =
    typeof body.productId === "string" ? body.productId.trim() : "";
  if (!mongoose.Types.ObjectId.isValid(productId)) {
    errors.push("Please select one of your listed products.");
  } else {
    data.productId = productId;
  }

  const quantityOffered = Number(body.quantityOffered);
  if (!Number.isFinite(quantityOffered) || quantityOffered <= 0) {
    errors.push("Offered quantity must be greater than 0.");
  } else {
    data.quantityOffered = Math.round(quantityOffered * 100) / 100;
  }

  if (
    body.pricePerUnit !== undefined &&
    body.pricePerUnit !== null &&
    body.pricePerUnit !== ""
  ) {
    const price = Number(body.pricePerUnit);
    if (!Number.isFinite(price) || price <= 0) {
      errors.push("Price per unit must be greater than 0.");
    } else {
      data.pricePerUnit = Math.round(price * 100) / 100;
    }
  } else {
    data.pricePerUnit = null; // Controller fills default from the farmer's product
  }

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (message.length > 500) {
    errors.push("Message cannot exceed 500 characters.");
  } else {
    data.message = message;
  }

  const source = body.source === "voice_call" ? "voice_call" : "app";
  data.source = source;

  return {
    valid: errors.length === 0,
    errors,
    data,
  };
}
