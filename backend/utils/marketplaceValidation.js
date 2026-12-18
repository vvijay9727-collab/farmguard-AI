import mongoose from "mongoose";
import { ALLOWED_CATEGORIES } from "../models/Product.js";

export const ALLOWED_SORT_VALUES = ["lowestPrice", "highestPrice", "newest"];

export function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseOptionalNonNegativeNumber(rawValue, fieldLabel, errors) {
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === "") {
    return undefined;
  }
  const num = Number(rawValue);
  if (!Number.isFinite(num) || num < 0) {
    errors.push(`${fieldLabel} must be a valid number greater than or equal to 0.`);
    return undefined;
  }
  return num;
}

export function validateMarketplaceListQuery(query = {}) {
  const errors = [];

  const search = typeof query.search === "string" ? query.search.trim() : "";
  if (search.length > 100) {
    errors.push("Search text cannot exceed 100 characters.");
  }

  const category =
    typeof query.category === "string" ? query.category.trim().toLowerCase() : "";
  if (category && !ALLOWED_CATEGORIES.includes(category)) {
    errors.push("Invalid category filter.");
  }

  const location =
    typeof query.location === "string" ? query.location.trim() : "";
  if (location.length > 100) {
    errors.push("Location filter cannot exceed 100 characters.");
  }

  const minPrice = parseOptionalNonNegativeNumber(
    query.minPrice,
    "Minimum price",
    errors
  );
  const maxPrice = parseOptionalNonNegativeNumber(
    query.maxPrice,
    "Maximum price",
    errors
  );
  const minQuantity = parseOptionalNonNegativeNumber(
    query.minQuantity,
    "Minimum quantity",
    errors
  );

  if (
    minPrice !== undefined &&
    maxPrice !== undefined &&
    minPrice > maxPrice
  ) {
    errors.push("Minimum price cannot be greater than maximum price.");
  }

  const sort =
    typeof query.sort === "string" && query.sort.trim() !== ""
      ? query.sort.trim()
      : "newest";
  if (!ALLOWED_SORT_VALUES.includes(sort)) {
    errors.push("Sort must be 'lowestPrice', 'highestPrice', or 'newest'.");
  }

  let page = 1;
  if (query.page !== undefined && String(query.page).trim() !== "") {
    const parsedPage = Number(query.page);
    if (!Number.isInteger(parsedPage) || parsedPage < 1) {
      errors.push("Page must be a whole number of 1 or greater.");
    } else {
      page = parsedPage;
    }
  }

  let limit = 12;
  if (query.limit !== undefined && String(query.limit).trim() !== "") {
    const parsedLimit = Number(query.limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 30) {
      errors.push("Limit must be a whole number between 1 and 30.");
    } else {
      limit = parsedLimit;
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    data: {
      search,
      category,
      location,
      minPrice,
      maxPrice,
      minQuantity,
      sort,
      page,
      limit,
    },
  };
}

export function validateCompareIdsQuery(query = {}) {
  const raw = typeof query.ids === "string" ? query.ids.trim() : "";
  if (!raw) {
    return {
      valid: false,
      errors: ["Please provide 2 or 3 product IDs to compare."],
    };
  }

  const parts = raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  const uniqueIds = [...new Set(parts)];
  if (uniqueIds.length < 2 || uniqueIds.length > 3) {
    return {
      valid: false,
      errors: ["Please select 2 or 3 distinct products to compare."],
    };
  }

  const invalidId = uniqueIds.find((id) => !mongoose.Types.ObjectId.isValid(id));
  if (invalidId) {
    return {
      valid: false,
      errors: ["One or more product IDs are invalid."],
    };
  }

  return { valid: true, ids: uniqueIds };
}
