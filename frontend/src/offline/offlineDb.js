import { deleteDB, openDB } from "idb";

const DB_PREFIX = "farmguard_user_";
const DB_VERSION = 1;
const ACTIVE_USER_KEY = "farmguard_active_offline_user_id";
const MAX_QUEUED_BLOB_BYTES = 15 * 1024 * 1024; // 15 MB soft offline limit

let memoryUserId = null;

export function setActiveOfflineUserId(userId) {
  memoryUserId = userId || null;
  try {
    if (userId) {
      window.localStorage.setItem(ACTIVE_USER_KEY, userId);
    } else {
      window.localStorage.removeItem(ACTIVE_USER_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getActiveOfflineUserId() {
  if (memoryUserId) return memoryUserId;
  try {
    return window.localStorage.getItem(ACTIVE_USER_KEY) || null;
  } catch {
    return null;
  }
}

function dbNameForUser(userId) {
  return `${DB_PREFIX}${userId}`;
}

export async function openUserOfflineDb(userId = getActiveOfflineUserId()) {
  if (!userId || typeof indexedDB === "undefined") {
    return null;
  }

  return openDB(dbNameForUser(userId), DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains("farms")) {
        db.createObjectStore("farms", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("crops")) {
        db.createObjectStore("crops", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("myProducts")) {
        db.createObjectStore("myProducts", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("faqEntries")) {
        db.createObjectStore("faqEntries", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("marketplaceCache")) {
        db.createObjectStore("marketplaceCache", { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains("syncQueue")) {
        const qStore = db.createObjectStore("syncQueue", { keyPath: "clientId" });
        qStore.createIndex("by_status", "status");
        qStore.createIndex("by_createdAt", "createdAt");
      }
      if (!db.objectStoreNames.contains("syncMeta")) {
        db.createObjectStore("syncMeta", { keyPath: "key" });
      }
    },
  });
}

export function emitSyncChange() {
  try {
    window.dispatchEvent(new CustomEvent("farmguard:sync-changed"));
  } catch {
    // Ignore outside browser
  }
}

export async function clearRuntimeApiCaches() {
  try {
    if (typeof caches !== "undefined") {
      await Promise.all([
        caches.delete("fg-own-api-cache"),
        caches.delete("fg-marketplace-cache"),
      ]);
    }
  } catch {
    // Ignore cache API errors
  }
}

export async function clearUserOfflineStorage(userId = getActiveOfflineUserId()) {
  await clearRuntimeApiCaches();
  setActiveOfflineUserId(null);
  if (!userId || typeof indexedDB === "undefined") return;
  try {
    await deleteDB(dbNameForUser(userId));
  } catch {
    // Ignore deletion issues if blocked
  }
}

export async function saveCollectionToCache(storeName, items = [], metaKey = storeName) {
  const db = await openUserOfflineDb();
  if (!db) return;

  const tx = db.transaction([storeName, "syncMeta"], "readwrite");
  const store = tx.objectStore(storeName);
  await store.clear();
  for (const item of items) {
    if (item?.id) {
      await store.put(item);
    }
  }
  await tx.objectStore("syncMeta").put({
    key: metaKey,
    updatedAt: new Date().toISOString(),
  });
  await tx.done;
}

export async function upsertCachedItem(storeName, item) {
  if (!item?.id) return;
  const db = await openUserOfflineDb();
  if (!db) return;
  await db.put(storeName, item);
}

export async function removeCachedItem(storeName, id) {
  if (!id) return;
  const db = await openUserOfflineDb();
  if (!db) return;
  await db.delete(storeName, id);
}

export async function readCollectionFromCache(storeName, metaKey = storeName) {
  const db = await openUserOfflineDb();
  if (!db) return { items: [], updatedAt: null };

  const [items, meta] = await Promise.all([
    db.getAll(storeName),
    db.get("syncMeta", metaKey),
  ]);
  return {
    items: items || [],
    updatedAt: meta?.updatedAt || null,
  };
}

export async function saveMarketplaceListCache(key, payload) {
  const db = await openUserOfflineDb();
  if (!db) return;
  await db.put("marketplaceCache", {
    key,
    payload,
    savedAt: new Date().toISOString(),
  });
}

export async function readMarketplaceListCache(key) {
  const db = await openUserOfflineDb();
  if (!db) return null;
  return db.get("marketplaceCache", key);
}

export async function listSyncQueue() {
  const db = await openUserOfflineDb();
  if (!db) return [];
  const items = await db.getAll("syncQueue");
  return (items || []).sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
}

export async function getQueueCounts() {
  const items = await listSyncQueue();
  let pending = 0;
  let failed = 0;
  let conflict = 0;
  for (const item of items) {
    if (item.status === "pending" || item.status === "syncing") pending += 1;
    else if (item.status === "failed") failed += 1;
    else if (item.status === "conflict") conflict += 1;
  }
  return {
    pending,
    failed,
    conflict,
    totalWaiting: pending + failed + conflict,
  };
}

export async function checkOfflineStorageNearLimit() {
  let blobBytes = 0;
  try {
    const queue = await listSyncQueue();
    for (const item of queue) {
      if (item.status !== "synced" && Array.isArray(item.payload?.imageBlobs)) {
        for (const entry of item.payload.imageBlobs) {
          blobBytes += entry?.blob?.size || entry?.size || 0;
        }
      }
    }
    if (blobBytes >= MAX_QUEUED_BLOB_BYTES) {
      return { nearLimit: true, blobBytes };
    }

    if (typeof navigator !== "undefined" && navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      if (est?.quota && est?.usage && est.usage / est.quota >= 0.85) {
        return { nearLimit: true, blobBytes };
      }
    }
  } catch {
    // Ignore estimate failure
  }
  return { nearLimit: false, blobBytes };
}

export async function enqueueOfflineAction({
  entity,
  operation,
  payload = {},
  targetId = null,
  baseVersion = null,
  displayLabel = "",
  clientId = null,
}) {
  const db = await openUserOfflineDb();
  if (!db) {
    throw new Error("Offline storage is unavailable for this session.");
  }

  const id =
    clientId ||
    (typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `fg-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`);

  const record = {
    clientId: id,
    entity,
    operation,
    targetId,
    payload,
    baseVersion,
    displayLabel,
    createdAt: new Date().toISOString(),
    status: "pending",
    attempts: 0,
    lastError: "",
    serverData: null,
  };

  await db.put("syncQueue", record);
  emitSyncChange();
  return record;
}

export async function updateSyncQueueItem(clientId, patch) {
  const db = await openUserOfflineDb();
  if (!db) return null;
  const existing = await db.get("syncQueue", clientId);
  if (!existing) return null;
  const updated = { ...existing, ...patch };
  await db.put("syncQueue", updated);
  emitSyncChange();
  return updated;
}

export async function removeSyncQueueItem(clientId) {
  const db = await openUserOfflineDb();
  if (!db) return;
  await db.delete("syncQueue", clientId);
  emitSyncChange();
}

export async function pruneOldSyncedItems(keepCount = 10) {
  const db = await openUserOfflineDb();
  if (!db) return;
  const items = await listSyncQueue();
  const synced = items.filter((i) => i.status === "synced");
  if (synced.length <= keepCount) return;
  const toDelete = synced.slice(0, synced.length - keepCount);
  const tx = db.transaction("syncQueue", "readwrite");
  for (const item of toDelete) {
    await tx.store.delete(item.clientId);
  }
  await tx.done;
}

/**
 * Overlays active (non-synced) offline queue changes onto cached records so UI
 * shows temporary local creations/edits with `_isOfflinePending: true`.
 */
export function mergeCachedWithQueue(entity, cachedItems = [], queueItems = []) {
  const result = cachedItems.map((item) => ({ ...item }));
  const byId = new Map(result.map((item) => [item.id, item]));

  for (const q of queueItems) {
    if (q.entity !== entity || q.status === "synced") continue;

    if (q.operation === "create") {
      const localId = `local-${q.clientId}`;
      const previewUrls = Array.isArray(q.payload?.imageBlobs)
        ? q.payload.imageBlobs
            .map((b) => (b?.blob ? URL.createObjectURL(b.blob) : null))
            .filter(Boolean)
        : [];
      const created = {
        ...q.payload,
        id: localId,
        images: previewUrls.length > 0 ? previewUrls : q.payload?.images || [],
        _isOfflinePending: true,
        _clientId: q.clientId,
        _syncStatus: q.status,
      };
      delete created.imageBlobs;
      result.unshift(created);
      byId.set(localId, created);
    } else if (
      (q.operation === "edit" ||
        q.operation === "update_quantity" ||
        q.operation === "update_price" ||
        q.operation === "update_availability") &&
      q.targetId &&
      byId.has(q.targetId)
    ) {
      const existing = byId.get(q.targetId);
      const patched = {
        ...existing,
        ...q.payload,
        _isOfflinePending: true,
        _clientId: q.clientId,
        _syncStatus: q.status,
      };
      delete patched.imageBlobs;
      const idx = result.findIndex((i) => i.id === q.targetId);
      if (idx >= 0) result[idx] = patched;
      byId.set(q.targetId, patched);
    } else if (q.operation === "delete" && q.targetId) {
      const idx = result.findIndex((i) => i.id === q.targetId);
      if (idx >= 0) {
        result[idx] = {
          ...result[idx],
          _isOfflineDeleting: true,
          _isOfflinePending: true,
          _clientId: q.clientId,
        };
      }
    }
  }

  return result;
}
