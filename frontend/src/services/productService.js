import { apiRequest, isNetworkFailureError } from "./api";
import {
  checkOfflineStorageNearLimit,
  enqueueOfflineAction,
  listSyncQueue,
  mergeCachedWithQueue,
  readCollectionFromCache,
  removeCachedItem,
  saveCollectionToCache,
  updateSyncQueueItem,
  upsertCachedItem,
} from "../offline/offlineDb";

function makeClientId() {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `fg-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export const CATEGORY_OPTIONS = [
  { value: "grains", labelKey: "catGrains" },
  { value: "vegetables", labelKey: "catVegetables" },
  { value: "fruits", labelKey: "catFruits" },
  { value: "pulses", labelKey: "catPulses" },
  { value: "spices", labelKey: "catSpices" },
  { value: "oilseeds", labelKey: "catOilseeds" },
  { value: "other", labelKey: "catOther" },
];

export const UNIT_OPTIONS = [
  { value: "kg", labelKey: "unitKg" },
  { value: "quintal", labelKey: "unitQuintal" },
  { value: "tonne", labelKey: "unitTonne" },
];

export function getUnitLabel(unit, t) {
  const match = UNIT_OPTIONS.find((item) => item.value === unit);
  return match ? t(match.labelKey) : unit;
}

export function getCategoryLabel(category, t) {
  const match = CATEGORY_OPTIONS.find((item) => item.value === category);
  return match ? t(match.labelKey) : category;
}

function buildProductSummary(products = []) {
  const availableProducts = products.filter(
    (p) => !p._isOfflineDeleting && p.availability === "available"
  );
  const availableQuantityByUnit = {};
  for (const item of availableProducts) {
    const qty = Number(item.quantity || 0);
    if (Number.isFinite(qty) && qty > 0) {
      availableQuantityByUnit[item.unit] =
        (availableQuantityByUnit[item.unit] || 0) + qty;
    }
  }
  return {
    totalCount: products.length,
    availableCount: availableProducts.length,
    availableQuantityByUnit,
  };
}

function extractFormDataPayload(formData) {
  if (!(formData instanceof FormData)) {
    return { payloadObj: { ...(formData || {}) }, imageBlobs: [] };
  }

  const payloadObj = {};
  const imageBlobs = [];
  for (const [key, value] of formData.entries()) {
    if (key === "images" && value instanceof Blob) {
      imageBlobs.push({
        blob: value,
        name: value.name || `photo-${imageBlobs.length + 1}.jpg`,
        size: value.size,
      });
    } else if (key === "existingImages") {
      try {
        payloadObj.existingImages = JSON.parse(value);
      } catch {
        payloadObj.existingImages = [];
      }
    } else if (key === "quantity" || key === "pricePerUnit" || key === "baseVersion") {
      payloadObj[key] = value === "" ? null : Number(value);
    } else if ((key === "farmId" || key === "cropId") && value === "") {
      payloadObj[key] = null;
    } else {
      payloadObj[key] = value;
    }
  }
  return { payloadObj, imageBlobs };
}

export async function listMyProducts({ lite = false } = {}) {
  try {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw Object.assign(new Error("Offline"), { isNetworkError: true });
    }
    const qs = lite ? "?lite=true" : "";
    const data = await apiRequest(`/api/products${qs}`);
    const serverProducts = data.products || [];
    await saveCollectionToCache("myProducts", serverProducts, "myProducts");
    const queue = await listSyncQueue();
    const merged = mergeCachedWithQueue("product", serverProducts, queue);
    return {
      products: merged,
      summary: buildProductSummary(merged),
      _fromCache: false,
      _savedAt: new Date().toISOString(),
    };
  } catch (err) {
    if (isNetworkFailureError(err)) {
      const [{ items, updatedAt }, queue] = await Promise.all([
        readCollectionFromCache("myProducts", "myProducts"),
        listSyncQueue(),
      ]);
      const merged = mergeCachedWithQueue("product", items, queue);
      return {
        products: merged,
        summary: buildProductSummary(merged),
        _fromCache: true,
        _savedAt: updatedAt,
      };
    }
    throw err;
  }
}

export async function getMyProduct(id) {
  if (String(id).startsWith("local-")) {
    const { items } = await readCollectionFromCache("myProducts", "myProducts");
    const queue = await listSyncQueue();
    const merged = mergeCachedWithQueue("product", items, queue);
    const match = merged.find((p) => p.id === id);
    if (match) return match;
  }
  try {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw Object.assign(new Error("Offline"), { isNetworkError: true });
    }
    const data = await apiRequest(`/api/products/${id}`);
    return data.product;
  } catch (err) {
    if (isNetworkFailureError(err)) {
      const { items } = await readCollectionFromCache("myProducts", "myProducts");
      const queue = await listSyncQueue();
      const merged = mergeCachedWithQueue("product", items, queue);
      const match = merged.find((p) => p.id === id);
      if (match) return match;
    }
    throw err;
  }
}

export async function createProduct(formData) {
  const clientId = makeClientId();
  try {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw Object.assign(new Error("Offline"), { isNetworkError: true });
    }
    const data = await apiRequest("/api/products", {
      method: "POST",
      body: formData,
      headers: { "Idempotency-Key": clientId },
    });
    if (data.product) await upsertCachedItem("myProducts", data.product);
    return data.product;
  } catch (err) {
    if (isNetworkFailureError(err)) {
      const { payloadObj, imageBlobs } = extractFormDataPayload(formData);
      const storageInfo = await checkOfflineStorageNearLimit();
      const q = await enqueueOfflineAction({
        clientId,
        entity: "product",
        operation: "create",
        payload: { ...payloadObj, imageBlobs },
        displayLabel: payloadObj.productName || "Product",
      });
      return {
        ...payloadObj,
        id: `local-${q.clientId}`,
        version: 1,
        _isOfflinePending: true,
        _queuedOffline: true,
        _storageNearlyFull: storageInfo.nearLimit,
        _clientId: q.clientId,
      };
    }
    throw err;
  }
}

export async function updateProduct(id, formData, { baseVersion = null } = {}) {
  if (String(id).startsWith("local-")) {
    const { payloadObj, imageBlobs } = extractFormDataPayload(formData);
    const clientId = String(id).replace("local-", "");
    await updateSyncQueueItem(clientId, {
      payload: { ...payloadObj, imageBlobs },
    });
    return {
      ...payloadObj,
      id,
      _isOfflinePending: true,
      _queuedOffline: true,
      _clientId: clientId,
    };
  }

  try {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw Object.assign(new Error("Offline"), { isNetworkError: true });
    }
    if (formData instanceof FormData && baseVersion !== null && !formData.has("baseVersion")) {
      formData.append("baseVersion", String(baseVersion));
    }
    const data = await apiRequest(`/api/products/${id}`, {
      method: "PUT",
      body: formData,
    });
    if (data.product) await upsertCachedItem("myProducts", data.product);
    return data.product;
  } catch (err) {
    if (isNetworkFailureError(err)) {
      const { payloadObj, imageBlobs } = extractFormDataPayload(formData);
      const storageInfo = await checkOfflineStorageNearLimit();
      const effBaseVersion = baseVersion ?? payloadObj.baseVersion ?? null;
      const q = await enqueueOfflineAction({
        entity: "product",
        operation: "edit",
        targetId: id,
        baseVersion: effBaseVersion,
        payload: { ...payloadObj, imageBlobs },
        displayLabel: payloadObj.productName || "Product",
      });
      return {
        ...payloadObj,
        id,
        _isOfflinePending: true,
        _queuedOffline: true,
        _storageNearlyFull: storageInfo.nearLimit,
        _clientId: q.clientId,
      };
    }
    throw err;
  }
}

export async function updateProductQuantity(
  id,
  quantity,
  { baseVersion = null, displayLabel = "Product" } = {}
) {
  try {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw Object.assign(new Error("Offline"), { isNetworkError: true });
    }
    const data = await apiRequest(`/api/products/${id}/quantity`, {
      method: "PATCH",
      body: { quantity, ...(baseVersion !== null ? { baseVersion } : {}) },
    });
    if (data.product) await upsertCachedItem("myProducts", data.product);
    return data.product;
  } catch (err) {
    if (isNetworkFailureError(err)) {
      const q = await enqueueOfflineAction({
        entity: "product",
        operation: "update_quantity",
        targetId: id,
        baseVersion,
        payload: { quantity },
        displayLabel,
      });
      return {
        id,
        quantity,
        _isOfflinePending: true,
        _queuedOffline: true,
        _clientId: q.clientId,
      };
    }
    throw err;
  }
}

export async function updateProductPrice(
  id,
  pricePerUnit,
  { baseVersion = null, displayLabel = "Product" } = {}
) {
  try {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw Object.assign(new Error("Offline"), { isNetworkError: true });
    }
    const data = await apiRequest(`/api/products/${id}/price`, {
      method: "PATCH",
      body: { pricePerUnit, ...(baseVersion !== null ? { baseVersion } : {}) },
    });
    if (data.product) await upsertCachedItem("myProducts", data.product);
    return data.product;
  } catch (err) {
    if (isNetworkFailureError(err)) {
      const q = await enqueueOfflineAction({
        entity: "product",
        operation: "update_price",
        targetId: id,
        baseVersion,
        payload: { pricePerUnit },
        displayLabel,
      });
      return {
        id,
        pricePerUnit,
        _isOfflinePending: true,
        _queuedOffline: true,
        _clientId: q.clientId,
      };
    }
    throw err;
  }
}

export async function updateProductAvailability(
  id,
  availability,
  { baseVersion = null, displayLabel = "Product" } = {}
) {
  try {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw Object.assign(new Error("Offline"), { isNetworkError: true });
    }
    const data = await apiRequest(`/api/products/${id}/availability`, {
      method: "PATCH",
      body: { availability, ...(baseVersion !== null ? { baseVersion } : {}) },
    });
    if (data.product) await upsertCachedItem("myProducts", data.product);
    return data.product;
  } catch (err) {
    if (isNetworkFailureError(err)) {
      const q = await enqueueOfflineAction({
        entity: "product",
        operation: "update_availability",
        targetId: id,
        baseVersion,
        payload: { availability },
        displayLabel,
      });
      return {
        id,
        availability,
        _isOfflinePending: true,
        _queuedOffline: true,
        _clientId: q.clientId,
      };
    }
    throw err;
  }
}

export async function deleteProduct(id, { baseVersion = null, displayLabel = "Product" } = {}) {
  if (String(id).startsWith("local-")) {
    const { removeSyncQueueItem } = await import("../offline/offlineDb");
    await removeSyncQueueItem(String(id).replace("local-", ""));
    return { deleted: true, id };
  }

  try {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw Object.assign(new Error("Offline"), { isNetworkError: true });
    }
    const qs =
      baseVersion !== null && baseVersion !== undefined
        ? `?baseVersion=${encodeURIComponent(String(baseVersion))}`
        : "";
    const res = await apiRequest(`/api/products/${id}${qs}`, {
      method: "DELETE",
    });
    await removeCachedItem("myProducts", id);
    return res;
  } catch (err) {
    if (isNetworkFailureError(err)) {
      const q = await enqueueOfflineAction({
        entity: "product",
        operation: "delete",
        targetId: id,
        baseVersion,
        payload: {},
        displayLabel,
      });
      return { deleted: false, queuedOffline: true, _queuedOffline: true, clientId: q.clientId };
    }
    throw err;
  }
}
