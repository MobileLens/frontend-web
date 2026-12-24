import { siteUrl } from "./auth";
import { apiFetch } from "./client";

// Fired in this tab after blockUploader(), with detail.photoId: every gallery shown loads again (usePagedPhotos).
export const UPLOADER_BLOCKED_EVENT = "uploader-blocked";

// better-auth: { session, user } for a valid token, null otherwise. user carries `role` and `username`.
export function getSession() {
  return apiFetch("/api/auth/get-session");
}

// The site shows one username; the backend's required `name` (shown on reviews) keeps the same value.
export function updateUsername(username) {
  return apiFetch("/api/auth/update-user", {
    method: "POST",
    body: JSON.stringify({ name: username, username }),
  });
}

// An unverified address changes at once; a verified one only after the link sent to it is opened.
export function changeEmail(newEmail) {
  return apiFetch("/api/auth/change-email", {
    method: "POST",
    body: JSON.stringify({ newEmail, callbackURL: siteUrl("/account") }),
  });
}

// Signing out other devices issues a new session token (returned as `token`).
export function changePassword({ currentPassword, newPassword }) {
  return apiFetch("/api/auth/change-password", {
    method: "POST",
    body: JSON.stringify({ currentPassword, newPassword, revokeOtherSessions: true }),
  });
}

// Pending offer to become a reviewer, or null.
export function getPromotionOffer() {
  return apiFetch("/api/account/promotion");
}

// decision: "accept" | "reject"
export function answerPromotionOffer(id, decision) {
  return apiFetch(`/api/account/promotion/${encodeURIComponent(id)}/${decision}`, {
    method: "POST",
  });
}

// People whose reviews and comments the user doesn't see, newest first: [{ userId, name, createdAt }].
export function getBlockedUsers() {
  return apiFetch("/api/account/blocks", { cache: "no-cache" });
}

export function blockUser(userId) {
  return apiFetch(`/api/account/blocks/${encodeURIComponent(userId)}`, { method: "POST" });
}

export function unblockUser(userId) {
  return apiFetch(`/api/account/blocks/${encodeURIComponent(userId)}`, { method: "DELETE" });
}

// Blocks of gallery photos' uploaders, newest first: [{ id, createdAt, photo: { id, url, thumbUrl, mediumUrl } | null }].
// Who uploaded a photo isn't public, so a block is known only by the photo it came from.
export async function getPhotoBlocks() {
  try {
    return await apiFetch("/api/account/photo-blocks", { cache: "no-cache" });
  } catch (err) {
    // a backend from before these blocks
    if (err.status === 404) return [];
    throw err;
  }
}

// Hides every gallery photo by the person who uploaded this one.
export async function blockUploader(photoId) {
  const result = await apiFetch("/api/account/photo-blocks", { method: "POST", body: JSON.stringify({ photoId }) });
  window.dispatchEvent(new CustomEvent(UPLOADER_BLOCKED_EVENT, { detail: { photoId } }));
  return result;
}

export function unblockUploader(blockId) {
  return apiFetch(`/api/account/photo-blocks/${encodeURIComponent(blockId)}`, { method: "DELETE" });
}

// { targetType: "review" | "comment" | "photo" | "phone" | "user", targetId, reason, details?, cameraId? }.
// reason: see REPORT_REASONS; cameraId: the lens a phone report is about.
export function reportContent(report) {
  return apiFetch("/api/reports", { method: "POST", body: JSON.stringify(report), keepCache: true });
}

// All personal data as JSON (GDPR export).
export function exportAccountData() {
  return apiFetch("/api/account/export");
}

// Anonymises the account and signs out all its sessions.
export function deleteAccount() {
  return apiFetch("/api/account", { method: "DELETE" });
}
