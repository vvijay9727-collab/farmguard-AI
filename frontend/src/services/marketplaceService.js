import { apiRequest, isNetworkFailureError } from "./api";
import {
  readMarketplaceListCache,
  saveMarketplaceListCache,
} from "../offline/offlineDb";

export async function fetchMarketplaceProducts(params = {}) {
  const query = new URLSearchParams();

  if (params.search?.trim()) query.set("search", params.search.trim());
  if (params.category) query.set("category", params.category);
  if (params.location?.trim()) query.set("location", params.location.trim());
  if (params.minPrice !== "" && params.minPrice !== undefined) {
    query.set("minPrice", String(params.minPrice));
  }
  if (params.maxPrice !== "" && params.maxPrice !== undefined) {
    query.set("maxPrice", String(params.maxPrice));
  }
  if (params.minQuantity !== "" && params.minQuantity !== undefined) {
    query.set("minQuantity", String(params.minQuantity));
  }
  if (params.sort) query.set("sort", params.sort);
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  if (params.lite) query.set("lite", "true");

  const qs = query.toString();
  const cacheKey = qs || "default";

  try {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw Object.assign(new Error("Offline"), { isNetworkError: true });
    }
    const data = await apiRequest(`/api/marketplace/products${qs ? `?${qs}` : ""}`);
    await saveMarketplaceListCache(cacheKey, data);
    return { ...data, _fromCache: false };
  } catch (err) {
    if (isNetworkFailureError(err)) {
      const cached = await readMarketplaceListCache(cacheKey);
      if (cached?.payload) {
        return {
          ...cached.payload,
          _fromCache: true,
          _savedAt: cached.savedAt,
        };
      }
    }
    throw err;
  }
}

export async function fetchMarketplaceProductById(id) {
  const data = await apiRequest(`/api/marketplace/products/${id}`);
  return data.product;
}

export async function fetchCompareProducts(ids = []) {
  const data = await apiRequest(
    `/api/marketplace/compare?ids=${encodeURIComponent(ids.join(","))}`
  );
  return data.products || [];
}
