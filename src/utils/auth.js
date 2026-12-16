export const TOKEN_KEY = "authToken";

// Fired in this tab when the token changes (the "storage" event only reaches other tabs).
export const AUTH_EVENT = "auth-change";

// Storage can be blocked by the browser (it then throws): treated as signed out, not as a crash.
export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function saveToken(token) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch (error) {
    console.error("Could not store the session:", error);
  }
  window.dispatchEvent(new Event(AUTH_EVENT));
}

export function removeToken() {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // nothing stored
  }
  window.dispatchEvent(new Event(AUTH_EVENT));
}

export function isLoggedIn() {
  return Boolean(getToken());
}
