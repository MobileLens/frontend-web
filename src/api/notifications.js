import { apiFetch } from "./client";

const FRESH = { cache: "no-cache" };

// { data: [{ id, type, payload, read, createdAt, phone, review }], page, limit }, newest first; no total.
// phone / review: what it is about, null when there is nothing or it no longer exists.
export function getNotifications(page = 1, limit = 30) {
  return apiFetch(`/api/notifications?page=${page}&limit=${limit}`, FRESH);
}

export async function getUnreadCount() {
  return (await apiFetch("/api/notifications/unread-count", FRESH)).unread;
}

export function markNotificationRead(id) {
  return apiFetch(`/api/notifications/${encodeURIComponent(id)}/read`, { method: "PATCH", keepCache: true });
}

export function markAllNotificationsRead() {
  return apiFetch("/api/notifications/read-all", { method: "POST", keepCache: true });
}
