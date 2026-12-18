import { apiRequest, isNetworkFailureError } from "./api";
import {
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

export function formatLocalizedDate(dateValue, language) {
  if (!dateValue) return "";
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return "";
  const localeMap = {
    en: "en-IN",
    te: "te-IN",
    hi: "hi-IN",
  };
  return date.toLocaleDateString(localeMap[language] || "en-IN", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function toDateInputValue(dateValue) {
  if (!dateValue) return "";
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

export async function listMyFarms() {
  try {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw Object.assign(new Error("Offline"), { isNetworkError: true });
    }
    const data = await apiRequest("/api/farms");
    const serverFarms = data.farms || [];
    await saveCollectionToCache("farms", serverFarms, "farms");
    const queue = await listSyncQueue();
    const merged = mergeCachedWithQueue("farm", serverFarms, queue);
    merged._fromCache = false;
    merged._savedAt = new Date().toISOString();
    return merged;
  } catch (err) {
    if (isNetworkFailureError(err)) {
      const [{ items, updatedAt }, queue] = await Promise.all([
        readCollectionFromCache("farms", "farms"),
        listSyncQueue(),
      ]);
      const merged = mergeCachedWithQueue("farm", items, queue);
      merged._fromCache = true;
      merged._savedAt = updatedAt;
      return merged;
    }
    throw err;
  }
}

export async function createFarm(payload) {
  const clientId = makeClientId();
  try {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw Object.assign(new Error("Offline"), { isNetworkError: true });
    }
    const data = await apiRequest("/api/farms", {
      method: "POST",
      body: payload,
      headers: { "Idempotency-Key": clientId },
    });
    if (data.farm) await upsertCachedItem("farms", data.farm);
    return data.farm;
  } catch (err) {
    if (isNetworkFailureError(err)) {
      const q = await enqueueOfflineAction({
        clientId,
        entity: "farm",
        operation: "create",
        payload,
        displayLabel: payload.farmName || payload.location || "Farm",
      });
      return {
        ...payload,
        id: `local-${q.clientId}`,
        version: 1,
        _isOfflinePending: true,
        _queuedOffline: true,
        _clientId: q.clientId,
      };
    }
    throw err;
  }
}

export async function updateFarm(id, payload) {
  if (String(id).startsWith("local-")) {
    const clientId = String(id).replace("local-", "");
    await updateSyncQueueItem(clientId, { payload });
    return {
      ...payload,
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
    const data = await apiRequest(`/api/farms/${id}`, {
      method: "PUT",
      body: payload,
    });
    if (data.farm) await upsertCachedItem("farms", data.farm);
    return data.farm;
  } catch (err) {
    if (isNetworkFailureError(err)) {
      const q = await enqueueOfflineAction({
        entity: "farm",
        operation: "edit",
        targetId: id,
        baseVersion: payload.baseVersion ?? null,
        payload,
        displayLabel: payload.farmName || "Farm",
      });
      return {
        ...payload,
        id,
        _isOfflinePending: true,
        _queuedOffline: true,
        _clientId: q.clientId,
      };
    }
    throw err;
  }
}

export async function deleteFarm(id) {
  const res = await apiRequest(`/api/farms/${id}`, {
    method: "DELETE",
  });
  await removeCachedItem("farms", id);
  return res;
}

export async function listMyCrops() {
  try {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw Object.assign(new Error("Offline"), { isNetworkError: true });
    }
    const data = await apiRequest("/api/crops");
    const serverCrops = data.crops || [];
    await saveCollectionToCache("crops", serverCrops, "crops");
    const queue = await listSyncQueue();
    const merged = mergeCachedWithQueue("crop", serverCrops, queue);
    merged._fromCache = false;
    merged._savedAt = new Date().toISOString();
    return merged;
  } catch (err) {
    if (isNetworkFailureError(err)) {
      const [{ items, updatedAt }, queue] = await Promise.all([
        readCollectionFromCache("crops", "crops"),
        listSyncQueue(),
      ]);
      const merged = mergeCachedWithQueue("crop", items, queue);
      merged._fromCache = true;
      merged._savedAt = updatedAt;
      return merged;
    }
    throw err;
  }
}

export async function getMyCrop(id) {
  if (String(id).startsWith("local-")) {
    const { items } = await readCollectionFromCache("crops", "crops");
    const queue = await listSyncQueue();
    const merged = mergeCachedWithQueue("crop", items, queue);
    const match = merged.find((c) => c.id === id);
    if (match) return match;
  }
  try {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw Object.assign(new Error("Offline"), { isNetworkError: true });
    }
    const data = await apiRequest(`/api/crops/${id}`);
    return data.crop;
  } catch (err) {
    if (isNetworkFailureError(err)) {
      const { items } = await readCollectionFromCache("crops", "crops");
      const queue = await listSyncQueue();
      const merged = mergeCachedWithQueue("crop", items, queue);
      const match = merged.find((c) => c.id === id);
      if (match) return match;
    }
    throw err;
  }
}

export async function createCrop(payload) {
  const clientId = makeClientId();
  try {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw Object.assign(new Error("Offline"), { isNetworkError: true });
    }
    const data = await apiRequest("/api/crops", {
      method: "POST",
      body: payload,
      headers: { "Idempotency-Key": clientId },
    });
    if (data.crop) await upsertCachedItem("crops", data.crop);
    return data.crop;
  } catch (err) {
    if (isNetworkFailureError(err)) {
      const q = await enqueueOfflineAction({
        clientId,
        entity: "crop",
        operation: "create",
        payload,
        displayLabel: payload.cropName || "Crop",
      });
      return {
        ...payload,
        id: `local-${q.clientId}`,
        version: 1,
        _isOfflinePending: true,
        _queuedOffline: true,
        _clientId: q.clientId,
      };
    }
    throw err;
  }
}

export async function updateCrop(id, payload) {
  if (String(id).startsWith("local-")) {
    const clientId = String(id).replace("local-", "");
    await updateSyncQueueItem(clientId, { payload });
    return {
      ...payload,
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
    const data = await apiRequest(`/api/crops/${id}`, {
      method: "PUT",
      body: payload,
    });
    if (data.crop) await upsertCachedItem("crops", data.crop);
    return data.crop;
  } catch (err) {
    if (isNetworkFailureError(err)) {
      const q = await enqueueOfflineAction({
        entity: "crop",
        operation: "edit",
        targetId: id,
        baseVersion: payload.baseVersion ?? null,
        payload,
        displayLabel: payload.cropName || "Crop",
      });
      return {
        ...payload,
        id,
        _isOfflinePending: true,
        _queuedOffline: true,
        _clientId: q.clientId,
      };
    }
    throw err;
  }
}

export async function deleteCrop(id, { baseVersion = null, displayLabel = "Crop" } = {}) {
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
    const res = await apiRequest(`/api/crops/${id}${qs}`, {
      method: "DELETE",
    });
    await removeCachedItem("crops", id);
    return res;
  } catch (err) {
    if (isNetworkFailureError(err)) {
      const q = await enqueueOfflineAction({
        entity: "crop",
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
