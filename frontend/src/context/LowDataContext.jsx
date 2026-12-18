import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useAuth } from "./AuthContext";

const LOW_DATA_KEY = "farmguard_low_data_mode";
const DISMISS_SUGGEST_KEY = "farmguard_low_data_suggest_dismissed";

const LowDataContext = createContext(null);

function readStoredBool(key, fallback = false) {
  try {
    const val = window.localStorage.getItem(key);
    if (val === "true") return true;
    if (val === "false") return false;
  } catch {
    // Ignore storage error
  }
  return fallback;
}

function detectSlowOrSaveData() {
  if (typeof navigator === "undefined") return false;
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  if (!conn) return false;
  if (conn.saveData === true) return true;
  return conn.effectiveType === "2g" || conn.effectiveType === "slow-2g";
}

export function LowDataProvider({ children }) {
  const { user, isAuthenticated, updateProfile } = useAuth();
  const [lowDataMode, setLowDataMode] = useState(() =>
    readStoredBool(LOW_DATA_KEY, false)
  );
  const [suggestDismissed, setSuggestDismissed] = useState(() =>
    readStoredBool(DISMISS_SUGGEST_KEY, false)
  );
  const [browserSuggestsLowData, setBrowserSuggestsLowData] = useState(() =>
    detectSlowOrSaveData()
  );

  // Sync user's DB preference on login/restore if no explicit override was toggled mid-session
  useEffect(() => {
    if (user && typeof user.lowDataMode === "boolean") {
      setLowDataMode(user.lowDataMode);
      try {
        window.localStorage.setItem(LOW_DATA_KEY, String(user.lowDataMode));
      } catch {
        // Ignore
      }
    }
  }, [user?.id, user?.lowDataMode]);

  // Apply data-low-data="true" on <html> so CSS disables non-essential animations cleanly
  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.dataset.lowData = lowDataMode ? "true" : "false";
    }
  }, [lowDataMode]);

  // Listen to navigator.connection changes (saveData / 2g / slow-2g) to suggest (never force) Low-data mode
  useEffect(() => {
    const conn =
      typeof navigator !== "undefined"
        ? navigator.connection || navigator.mozConnection || navigator.webkitConnection
        : null;

    function handleChange() {
      setBrowserSuggestsLowData(detectSlowOrSaveData());
    }

    if (conn?.addEventListener) {
      conn.addEventListener("change", handleChange);
      return () => conn.removeEventListener("change", handleChange);
    }
    return undefined;
  }, []);

  const setLowDataEnabled = useCallback(
    async (nextVal) => {
      const boolVal = Boolean(nextVal);
      setLowDataMode(boolVal);
      try {
        window.localStorage.setItem(LOW_DATA_KEY, String(boolVal));
      } catch {
        // Ignore
      }
      if (boolVal) {
        setSuggestDismissed(true);
      }
      if (isAuthenticated && updateProfile) {
        try {
          await updateProfile({ lowDataMode: boolVal });
        } catch {
          // Keep local preference working even if offline/unreachable
        }
      }
    },
    [isAuthenticated, updateProfile]
  );

  const dismissSuggestion = useCallback(() => {
    setSuggestDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_SUGGEST_KEY, "true");
    } catch {
      // Ignore
    }
  }, []);

  const value = useMemo(
    () => ({
      lowDataMode,
      suggestLowData: Boolean(browserSuggestsLowData && !lowDataMode && !suggestDismissed),
      setLowDataEnabled,
      toggleLowDataMode: () => setLowDataEnabled(!lowDataMode),
      dismissSuggestion,
    }),
    [lowDataMode, browserSuggestsLowData, suggestDismissed, setLowDataEnabled, dismissSuggestion]
  );

  return <LowDataContext.Provider value={value}>{children}</LowDataContext.Provider>;
}

export function useLowData() {
  const ctx = useContext(LowDataContext);
  if (!ctx) {
    throw new Error("useLowData must be used inside LowDataProvider");
  }
  return ctx;
}
