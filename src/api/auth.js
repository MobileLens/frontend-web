import { apiFetch } from "./client";
import { removeToken } from "../utils/auth";

// Where the backend sends the browser after a link from an e-mail. It has to be a full URL, or the
// backend treats it as a path on its own domain. Only the deployed site is a trusted origin, so the
// dev server leaves it out and the backend's default applies. path starts with "/" and is inside the
// app, so it goes under the Vite base ("/repo/" when hosted at <user>.github.io/repo/).
export function siteUrl(path) {
  if (import.meta.env.DEV) return undefined;
  const base = import.meta.env.BASE_URL.replace(/\/+$/, "");
  return new URL(base + path, window.location.origin).href;
}

// Returns { token, user }. token is null when the backend requires e-mail verification.
export async function registerUser({
  name,
  username,
  email,
  password,
}) {
  return apiFetch("/api/auth/sign-up/email", {
    method: "POST",
    anonymous: true,
    body: JSON.stringify({
      name,
      username,
      email,
      password,
      callbackURL: siteUrl("/login?verified=1"),
    }),
  });
}

// Returns { token, user }.
export async function loginUser({
  email,
  password,
}) {
  return apiFetch("/api/auth/sign-in/email", {
    method: "POST",
    anonymous: true,
    body: JSON.stringify({
      email,
      password,
    }),
  });
}

// Sends the confirmation link again to an unverified address. Answers { status: true }.
export async function resendVerification(email) {
  return apiFetch("/api/auth/send-verification-email", {
    method: "POST",
    anonymous: true,
    body: JSON.stringify({ email, callbackURL: siteUrl("/login?verified=1") }),
  });
}

// Sends a reset link when the account exists; the answer doesn't say whether it does.
export async function requestPasswordReset(email) {
  return apiFetch("/api/auth/request-password-reset", {
    method: "POST",
    anonymous: true,
    body: JSON.stringify({ email, redirectTo: siteUrl("/reset-password") }),
  });
}

// token comes from the reset link: the backend adds ?token=... (or ?error=...) to redirectTo.
export async function resetPassword(token, newPassword) {
  return apiFetch("/api/auth/reset-password", {
    method: "POST",
    anonymous: true,
    body: JSON.stringify({ token, newPassword }),
  });
}

// Invalidates the session on the server (and its cookie); the local token is dropped either way.
export async function logoutUser() {
  try {
    await apiFetch("/api/auth/sign-out", {
      method: "POST",
      body: JSON.stringify({}),
    });
  } finally {
    removeToken();
  }
}
