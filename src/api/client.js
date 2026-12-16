import { clearCache } from "./cache";
import { getToken, removeToken } from "../utils/auth";

// Empty in dev (Vite proxies /api); set at build time when the app is hosted elsewhere.
const API_URL = import.meta.env.VITE_API_URL ?? "";

// keepCache: a POST that changes nothing shown in the app (a search, a counted view).
// anonymous: send no token (signing in, signing up, password reset), so a 401 there - a wrong
// password - never signs out a session that is already stored.
export async function apiFetch(endpoint, { keepCache = false, anonymous = false, ...options } = {}) {
  const token = anonymous ? null : getToken();

  const headers = {
    "Accept-Language": "en",
    ...options.headers,
  };

  if (options.body && !(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(API_URL + endpoint, {
      ...options,
      headers,
    });
  } catch (cause) {
    // Offline, DNS, CORS...: the browser's own text ("Failed to fetch", "Load failed") means nothing to users.
    const error = new Error("API error: network", { cause });
    error.network = true;
    throw error;
  }

  if (!response.ok) {
    // Expired or revoked session (e.g. after a ban). Only when a token was sent,
    // so a wrong-password 401 on the login form doesn't touch anything.
    if (response.status === 401 && token) {
      removeToken();
    }

    let errorMessage = `API error: ${response.status}`;
    let errorData = null;

    try {
      errorData = await response.json();

      // backend: { error, code, ...extra }; better-auth (/api/auth/*): { message, code }
      if (errorData.error) {
        errorMessage = errorData.error;
      } else if (errorData.message) {
        errorMessage = errorData.message;
      }
    } catch {
      // not JSON - keep the generic message
    }

    const error = new Error(errorMessage);
    error.status = response.status;
    error.code = errorData?.code;
    error.data = errorData;
    throw error;
  }

  if (options.method && options.method !== "GET" && !keepCache) {
    clearCache();
  }

  // 204, or a 200 with an empty body: response.json() would throw on "".
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

// What to tell the user about a failed request: the backend's own message when it sent one,
// otherwise `fallback` (never "API error: 500" or the browser's network error text).
// Errors the app throws itself (no "API error" prefix) keep their message.
export function errorText(err, fallback) {
  if (err?.network) return `${fallback} Check your connection and try again.`;
  const message = err?.message;
  return message && !message.startsWith("API error") ? message : fallback;
}
