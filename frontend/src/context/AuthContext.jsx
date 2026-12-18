import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  apiRequest,
  getStoredToken,
  isNetworkFailureError,
  setStoredToken,
} from "../services/api";
import { useTranslation } from "../hooks/useTranslation";
import {
  clearUserOfflineStorage,
  getActiveOfflineUserId,
  setActiveOfflineUserId,
} from "../offline/offlineDb";

const AuthContext = createContext(null);

const ALLOWED_ROLES = ["farmer", "buyer"];
const OFFLINE_USER_KEY = "farmguard_offline_user";

function readCachedUserSnapshot() {
  try {
    const raw = window.localStorage.getItem(OFFLINE_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && ALLOWED_ROLES.includes(parsed.role) ? parsed : null;
  } catch {
    return null;
  }
}

function writeCachedUserSnapshot(nextUser) {
  try {
    if (!nextUser) {
      window.localStorage.removeItem(OFFLINE_USER_KEY);
      return;
    }
    window.localStorage.setItem(
      OFFLINE_USER_KEY,
      JSON.stringify({
        id: nextUser.id,
        name: nextUser.name,
        role: nextUser.role,
        preferredLanguage: nextUser.preferredLanguage,
        location: nextUser.location || "",
        buyerType: nextUser.buyerType || undefined,
        smsNotifications: Boolean(nextUser.smsNotifications),
      })
    );
  } catch {
    // Ignore storage error
  }
}

export function AuthProvider({ children }) {
  const { setLanguage } = useTranslation();
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => getStoredToken());
  const [loading, setLoading] = useState(() => Boolean(getStoredToken()));

  const applySession = useCallback(
    (nextToken, nextUser) => {
      if (!nextUser || !ALLOWED_ROLES.includes(nextUser.role)) {
        setStoredToken(null);
        setToken(null);
        setUser(null);
        return;
      }
      setStoredToken(nextToken);
      setToken(nextToken);
      setUser(nextUser);
      writeCachedUserSnapshot(nextUser);
      setActiveOfflineUserId(nextUser.id);
      if (nextUser.preferredLanguage) {
        setLanguage(nextUser.preferredLanguage);
      }
    },
    [setLanguage]
  );

  const logout = useCallback(() => {
    const currentId = user?.id || getActiveOfflineUserId();
    setStoredToken(null);
    setToken(null);
    setUser(null);
    writeCachedUserSnapshot(null);
    clearUserOfflineStorage(currentId);
  }, [user?.id]);

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      const existingToken = getStoredToken();
      if (!existingToken) {
        if (active) setLoading(false);
        return;
      }

      try {
        const data = await apiRequest("/api/auth/me", { token: existingToken });
        if (active && data.user && ALLOWED_ROLES.includes(data.user.role)) {
          setUser(data.user);
          setToken(existingToken);
          writeCachedUserSnapshot(data.user);
          setActiveOfflineUserId(data.user.id);
          if (data.user.preferredLanguage) {
            setLanguage(data.user.preferredLanguage);
          }
        } else if (active) {
          logout();
        }
      } catch (err) {
        if (active) {
          // If offline / network failure, restore safe non-secret user snapshot so farmer can work offline!
          if (isNetworkFailureError(err)) {
            const cachedUser = readCachedUserSnapshot();
            if (cachedUser) {
              setUser(cachedUser);
              setToken(existingToken);
              setActiveOfflineUserId(cachedUser.id);
              if (cachedUser.preferredLanguage) {
                setLanguage(cachedUser.preferredLanguage);
              }
            }
          } else {
            logout();
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    restoreSession();
    return () => {
      active = false;
    };
  }, [logout, setLanguage]);

  const register = useCallback(
    async (payload) => {
      const data = await apiRequest("/api/auth/register", {
        method: "POST",
        body: payload,
      });
      applySession(data.token, data.user);
      return data.user;
    },
    [applySession]
  );

  const login = useCallback(
    async (payload) => {
      const data = await apiRequest("/api/auth/login", {
        method: "POST",
        body: payload,
      });
      applySession(data.token, data.user);
      return data.user;
    },
    [applySession]
  );

  const updateProfile = useCallback(
    async (updates) => {
      const data = await apiRequest("/api/auth/update-profile", {
        method: "PUT",
        body: updates,
      });
      if (data.user && ALLOWED_ROLES.includes(data.user.role)) {
        setUser(data.user);
        writeCachedUserSnapshot(data.user);
        if (data.user.preferredLanguage) {
          setLanguage(data.user.preferredLanguage);
        }
      }
      return data.user;
    },
    [setLanguage]
  );

  const setPhonePin = useCallback(async (pin) => {
    const data = await apiRequest("/api/auth/phone-pin", {
      method: "POST",
      body: { pin },
    });
    if (data.user && ALLOWED_ROLES.includes(data.user.role)) {
      setUser(data.user);
      writeCachedUserSnapshot(data.user);
    }
    return data.user;
  }, []);

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      isAuthenticated: Boolean(user && token),
      register,
      login,
      logout,
      updateProfile,
      setPhonePin,
    }),
    [user, token, loading, register, login, logout, updateProfile, setPhonePin]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside an AuthProvider");
  }
  return context;
}
