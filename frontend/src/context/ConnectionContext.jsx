import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAuth } from "./AuthContext";
import { getQueueCounts } from "../offline/offlineDb";
import { processSyncQueue } from "../offline/syncEngine";
import { apiUrl } from "../services/api";

const ConnectionContext = createContext(null);

export function ConnectionProvider({ children }) {
  const { user, isAuthenticated } = useAuth();
  const [status, setStatus] = useState(() =>
    typeof navigator !== "undefined" && navigator.onLine === false
      ? "offline"
      : "online"
  );
  const [queueCounts, setQueueCounts] = useState({
    pending: 0,
    failed: 0,
    conflict: 0,
    totalWaiting: 0,
  });
  const [syncingNow, setSyncingNow] = useState(false);
  const [syncReauthRequired, setSyncReauthRequired] = useState(false);
  const [syncToast, setSyncToast] = useState("");
  const prevStatusRef = useRef(status);

  const refreshCounts = useCallback(async () => {
    try {
      const counts = await getQueueCounts();
      setQueueCounts(counts);
    } catch {
      // Ignore IDB closed during logout
    }
  }, []);

  const triggerSync = useCallback(
    async ({ includeFailed = false, onlyClientId = null } = {}) => {
      if (!isAuthenticated || user?.role !== "farmer") return null;
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setStatus("offline");
        return null;
      }
      setSyncingNow(true);
      try {
        const res = await processSyncQueue({ includeFailed, onlyClientId });
        if (res?.authError) {
          setSyncReauthRequired(true);
        } else if (res?.synced > 0) {
          setSyncReauthRequired(false);
          setSyncToast("syncSuccessToast");
        }
        await refreshCounts();
        return res;
      } finally {
        setSyncingNow(false);
      }
    },
    [isAuthenticated, user?.role, refreshCounts]
  );

  const checkConnection = useCallback(async () => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setStatus("offline");
      return "offline";
    }

    const start = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(apiUrl("/api/health"), {
        method: "GET",
        cache: "no-store",
        signal: controller.signal,
      });
      clearTimeout(timer);
      const elapsed = Date.now() - start;

      if (!res.ok) {
        setStatus("offline");
        return "offline";
      }

      const effectiveType = navigator?.connection?.effectiveType;
      const isSlow = elapsed > 2200 || effectiveType === "slow-2g" || effectiveType === "2g";
      const next = isSlow ? "slow" : "online";
      setStatus(next);
      return next;
    } catch {
      clearTimeout(timer);
      setStatus("offline");
      return "offline";
    }
  }, []);

  // Listen to browser online/offline events & sync-changed custom events
  useEffect(() => {
    function onOffline() {
      setStatus("offline");
    }
    async function onOnline() {
      const next = await checkConnection();
      if (next !== "offline" && isAuthenticated && user?.role === "farmer") {
        triggerSync({ includeFailed: false });
      }
    }
    function onSyncChanged() {
      refreshCounts();
    }

    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    window.addEventListener("farmguard:sync-changed", onSyncChanged);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("farmguard:sync-changed", onSyncChanged);
    };
  }, [checkConnection, isAuthenticated, user?.role, triggerSync, refreshCounts]);

  // Run lightweight check once on app open / login and auto-sync pending farmer items
  useEffect(() => {
    let active = true;
    async function init() {
      await refreshCounts();
      const next = await checkConnection();
      if (active && next !== "offline" && isAuthenticated && user?.role === "farmer") {
        await triggerSync({ includeFailed: false });
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [isAuthenticated, user?.id, user?.role, checkConnection, refreshCounts, triggerSync]);

  // Auto-clear brief sync toast
  useEffect(() => {
    if (!syncToast) return undefined;
    const t = setTimeout(() => setSyncToast(""), 4500);
    return () => clearTimeout(t);
  }, [syncToast]);

  // Track offline -> online transition
  useEffect(() => {
    prevStatusRef.current = status;
  }, [status]);

  const value = useMemo(
    () => ({
      status,
      isOnline: status !== "offline",
      isOffline: status === "offline",
      isSlow: status === "slow",
      queueCounts,
      syncingNow,
      syncReauthRequired,
      syncToast,
      setStatus,
      checkConnection,
      triggerSync,
      refreshCounts,
      clearSyncToast: () => setSyncToast(""),
    }),
    [
      status,
      queueCounts,
      syncingNow,
      syncReauthRequired,
      syncToast,
      checkConnection,
      triggerSync,
      refreshCounts,
    ]
  );

  return (
    <ConnectionContext.Provider value={value}>
      {children}
    </ConnectionContext.Provider>
  );
}

export function useConnection() {
  const ctx = useContext(ConnectionContext);
  if (!ctx) {
    throw new Error("useConnection must be used inside ConnectionProvider");
  }
  return ctx;
}
