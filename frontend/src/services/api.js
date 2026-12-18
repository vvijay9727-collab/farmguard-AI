const TOKEN_KEY = "farmguard_auth_token";

const configuredApiUrl = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, "");
export const API_BASE_URL =
  configuredApiUrl || (import.meta.env.DEV ? "http://localhost:5000" : "");

export function apiUrl(path) {
  if (/^[a-z][a-z\d+.-]*:/i.test(path) || path.startsWith("//")) {
    return path;
  }

  const baseUrl = API_BASE_URL.replace(/\/api$/i, "");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${baseUrl}${normalizedPath}`;
}

export function getStoredToken() {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function isNetworkFailureError(err) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return true;
  }
  if (!err) return false;
  if (err.isNetworkError || err.name === "TypeError") {
    return true;
  }
  const msg = String(err.message || "").toLowerCase();
  if (msg.includes("failed to fetch") || msg.includes("networkerror")) {
    return true;
  }
  // A 5xx response without an error payload usually means the backend is unreachable.
  if (err.status >= 500 && !err.data?.error) {
    return true;
  }
  return false;
}

export async function apiRequest(
  path,
  { method = "GET", body, token, headers: extraHeaders = {} } = {}
) {
  const authToken = token ?? getStoredToken();
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  const headers = { ...extraHeaders };

  if (!isFormData) {
    headers["Content-Type"] = "application/json";
  }

  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  let response;
  try {
    response = await fetch(apiUrl(path), {
      method,
      headers,
      body:
        body === undefined
          ? undefined
          : isFormData
            ? body
            : JSON.stringify(body),
    });
  } catch (netErr) {
    const wrapped = new Error(netErr?.message || "Network unavailable");
    wrapped.isNetworkError = true;
    wrapped.status = 0;
    wrapped.data = {};
    throw wrapped;
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.error || `Request failed (${response.status})`);
    error.status = response.status;
    error.data = data;
    if (response.status >= 500 && !data.error) {
      error.isNetworkError = true;
    }
    throw error;
  }

  return data;
}
