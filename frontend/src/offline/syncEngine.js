import { apiRequest, isNetworkFailureError } from "../services/api";
import {
  getActiveOfflineUserId,
  listSyncQueue,
  pruneOldSyncedItems,
  removeCachedItem,
  removeSyncQueueItem,
  updateSyncQueueItem,
  upsertCachedItem,
  emitSyncChange,
} from "./offlineDb";

const FALLBACK_LOCK_KEY = "farmguard_sync_lock_ts";
let localSyncPromise = null;

function waitMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function acquireTabLock(fn) {
  if (typeof navigator !== "undefined" && navigator.locks?.request) {
    return navigator.locks.request(
      "farmguard_offline_sync_lock",
      { ifAvailable: true },
      async (lock) => {
        if (!lock) return { skipped: true };
        return fn();
      }
    );
  }

  // Fallback cross-tab timestamp lock (15s TTL)
  const now = Date.now();
  try {
    const existing = Number(window.localStorage.getItem(FALLBACK_LOCK_KEY) || 0);
    if (existing && now - existing < 15000) {
      return { skipped: true };
    }
    window.localStorage.setItem(FALLBACK_LOCK_KEY, String(now));
  } catch {
    // Ignore storage error
  }

  try {
    return await fn();
  } finally {
    try {
      window.localStorage.removeItem(FALLBACK_LOCK_KEY);
    } catch {
      // Ignore
    }
  }
}

async function uploadProductBlobs(imageBlobs = [], clientId) {
  if (!Array.isArray(imageBlobs) || imageBlobs.length === 0) return [];
  const formData = new FormData();
  imageBlobs.forEach((entry, idx) => {
    const blob = entry?.blob || entry;
    const filename = entry?.name || `offline-photo-${idx + 1}.jpg`;
    formData.append("images", blob, filename);
  });

  const data = await apiRequest("/api/products/upload-images", {
    method: "POST",
    body: formData,
    headers: {
      "Idempotency-Key": `${clientId}-img`,
    },
  });
  return data.images || [];
}

async function replayQueueItem(item) {
  const { clientId, entity, operation, targetId, payload = {}, baseVersion } = item;
  const idempHeaders = { "Idempotency-Key": clientId };

  if (entity === "farm") {
    if (operation === "create") {
      const res = await apiRequest("/api/farms", {
        method: "POST",
        body: payload,
        headers: idempHeaders,
      });
      if (res.farm) await upsertCachedItem("farms", res.farm);
      return res;
    }
    if (operation === "edit") {
      const res = await apiRequest(`/api/farms/${targetId}`, {
        method: "PUT",
        body: { ...payload, baseVersion },
      });
      if (res.farm) await upsertCachedItem("farms", res.farm);
      return res;
    }
  }

  if (entity === "crop") {
    if (operation === "create") {
      const res = await apiRequest("/api/crops", {
        method: "POST",
        body: payload,
        headers: idempHeaders,
      });
      if (res.crop) await upsertCachedItem("crops", res.crop);
      return res;
    }
    if (operation === "edit") {
      const res = await apiRequest(`/api/crops/${targetId}`, {
        method: "PUT",
        body: { ...payload, baseVersion },
      });
      if (res.crop) await upsertCachedItem("crops", res.crop);
      return res;
    }
    if (operation === "delete") {
      const qs =
        baseVersion !== null && baseVersion !== undefined
          ? `?baseVersion=${encodeURIComponent(String(baseVersion))}`
          : "";
      const res = await apiRequest(`/api/crops/${targetId}${qs}`, {
        method: "DELETE",
      });
      await removeCachedItem("crops", targetId);
      return res;
    }
  }

  if (entity === "product") {
    if (operation === "create") {
      let uploadedImages = Array.isArray(payload.uploadedImages)
        ? [...payload.uploadedImages]
        : [];
      if (Array.isArray(payload.imageBlobs) && payload.imageBlobs.length > 0) {
        const paths = await uploadProductBlobs(payload.imageBlobs, clientId);
        uploadedImages = [...uploadedImages, ...paths];
      }
      const cleanPayload = { ...payload, uploadedImages };
      delete cleanPayload.imageBlobs;

      const res = await apiRequest("/api/products", {
        method: "POST",
        body: cleanPayload,
        headers: idempHeaders,
      });
      if (res.product) await upsertCachedItem("myProducts", res.product);
      return res;
    }

    if (operation === "edit") {
      let uploadedImages = Array.isArray(payload.uploadedImages)
        ? [...payload.uploadedImages]
        : [];
      if (Array.isArray(payload.imageBlobs) && payload.imageBlobs.length > 0) {
        const paths = await uploadProductBlobs(payload.imageBlobs, clientId);
        uploadedImages = [...uploadedImages, ...paths];
      }
      const cleanPayload = {
        ...payload,
        uploadedImages,
        baseVersion,
      };
      delete cleanPayload.imageBlobs;

      const res = await apiRequest(`/api/products/${targetId}`, {
        method: "PUT",
        body: cleanPayload,
      });
      if (res.product) await upsertCachedItem("myProducts", res.product);
      return res;
    }

    if (operation === "update_quantity") {
      const res = await apiRequest(`/api/products/${targetId}/quantity`, {
        method: "PATCH",
        body: { quantity: payload.quantity, baseVersion },
      });
      if (res.product) await upsertCachedItem("myProducts", res.product);
      return res;
    }

    if (operation === "update_price") {
      const res = await apiRequest(`/api/products/${targetId}/price`, {
        method: "PATCH",
        body: { pricePerUnit: payload.pricePerUnit, baseVersion },
      });
      if (res.product) await upsertCachedItem("myProducts", res.product);
      return res;
    }

    if (operation === "update_availability") {
      const res = await apiRequest(`/api/products/${targetId}/availability`, {
        method: "PATCH",
        body: { availability: payload.availability, baseVersion },
      });
      if (res.product) await upsertCachedItem("myProducts", res.product);
      return res;
    }

    if (operation === "delete") {
      const qs =
        baseVersion !== null && baseVersion !== undefined
          ? `?baseVersion=${encodeURIComponent(String(baseVersion))}`
          : "";
      const res = await apiRequest(`/api/products/${targetId}${qs}`, {
        method: "DELETE",
      });
      await removeCachedItem("myProducts", targetId);
      return res;
    }
  }

  if (entity === "notification") {
    if (operation === "mark_read") {
      return apiRequest(`/api/notifications/${targetId}/read`, {
        method: "PATCH",
      });
    }
    if (operation === "mark_all_read") {
      return apiRequest("/api/notifications/read-all", {
        method: "PATCH",
      });
    }
  }

  throw new Error(`Unsupported queued operation: ${entity}.${operation}`);
}

/**
 * Processes pending/failed queue items sequentially in order under a cross-tab lock.
 * Options: `{ includeFailed: true, onlyClientId: null }`.
 */
export async function processSyncQueue({
  includeFailed = false,
  onlyClientId = null,
} = {}) {
  if (!getActiveOfflineUserId()) {
    return { synced: 0, failed: 0, conflicts: 0, authError: false };
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { synced: 0, failed: 0, conflicts: 0, authError: false, offline: true };
  }

  if (localSyncPromise) {
    return localSyncPromise;
  }

  localSyncPromise = acquireTabLock(async () => {
    const queue = await listSyncQueue();
    const candidates = queue.filter((item) => {
      if (onlyClientId && item.clientId !== onlyClientId) return false;
      if (item.status === "pending") return true;
      if (includeFailed && item.status === "failed") return true;
      return false;
    });

    let synced = 0;
    let failed = 0;
    let conflicts = 0;
    let authError = false;

    for (const item of candidates) {
      await updateSyncQueueItem(item.clientId, {
        status: "syncing",
        lastError: "",
      });

      let done = false;
      const maxAttempts = includeFailed ? 1 : 2;

      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        try {
          await replayQueueItem(item);
          await updateSyncQueueItem(item.clientId, {
            status: "synced",
            attempts: (item.attempts || 0) + attempt,
            lastError: "",
            syncedAt: new Date().toISOString(),
          });
          synced += 1;
          done = true;
          break;
        } catch (err) {
          if (err?.status === 401 || err?.status === 403) {
            await updateSyncQueueItem(item.clientId, {
              status: "pending",
              attempts: (item.attempts || 0) + attempt,
              lastError: err.message || "Authentication required",
            });
            authError = true;
            done = true;
            break;
          }

          if (err?.status === 409 && err?.data?.errorCode === "VERSION_CONFLICT") {
            await updateSyncQueueItem(item.clientId, {
              status: "conflict",
              attempts: (item.attempts || 0) + attempt,
              lastError: err.data?.error || err.message,
              serverData: err.data?.serverData || null,
            });
            conflicts += 1;
            done = true;
            break;
          }

          if (attempt < maxAttempts && isNetworkFailureError(err)) {
            await waitMs(750 * attempt);
            continue;
          }

          await updateSyncQueueItem(item.clientId, {
            status: "failed",
            attempts: (item.attempts || 0) + attempt,
            lastError: err?.data?.error || err?.message || "Sync failed",
          });
          failed += 1;
          done = true;
          break;
        }
      }

      if (authError || !done) {
        break;
      }
    }

    await pruneOldSyncedItems(10);
    if (synced > 0) {
      window.dispatchEvent(new CustomEvent("farmguard:sync-completed", { detail: { synced } }));
    }
    emitSyncChange();
    return { synced, failed, conflicts, authError };
  }).finally(() => {
    localSyncPromise = null;
  });

  return localSyncPromise;
}

export async function resolveConflictKeepMine(clientId) {
  const queue = await listSyncQueue();
  const item = queue.find((q) => q.clientId === clientId);
  if (!item || !item.serverData) return null;

  await updateSyncQueueItem(clientId, {
    baseVersion: item.serverData.version,
    status: "pending",
    lastError: "",
  });

  return processSyncQueue({ onlyClientId: clientId });
}

export async function resolveConflictKeepServer(clientId) {
  const queue = await listSyncQueue();
  const item = queue.find((q) => q.clientId === clientId);
  if (!item) return;

  const storeMap = {
    farm: "farms",
    crop: "crops",
    product: "myProducts",
  };
  const storeName = storeMap[item.entity];
  if (storeName && item.serverData) {
    await upsertCachedItem(storeName, item.serverData);
  }
  await removeSyncQueueItem(clientId);
}
