import { apiFetch } from "./client";

// Moderator and admin endpoints. Lists are read with `cache: "no-cache"` so a change made
// a moment ago is never hidden behind a cached response.
const FRESH = { cache: "no-cache" };

// What waits for a moderator: { reports, bugReports, reviews, cameras, photos, phones }, each { count, oldestAt }.
export function getQueues() {
  return apiFetch("/api/admin/queues", FRESH);
}

// What the staff decided lately: { data: [{ id, action, createdAt, actor, target }], page, limit, total }, newest first.
// target: { type, id, label, about?, reviewId?, smartphoneId? }, null once it no longer exists. Moderators don't get
// bans, role changes and deleted accounts.
export function getStaffActions(page = 1, limit = 20) {
  return apiFetch(`/api/admin/actions?page=${page}&limit=${limit}`, FRESH);
}

// Reports from users

// status: "open" | "resolved" | "dismissed". { data, page, limit, total }, the most reported things first and
// reports of one thing next to each other. target: what was reported, null once it no longer exists.
// camera: the lens a phone report is about, when it names one (cameraId).
export function getReports(status, page = 1, limit = 20) {
  return apiFetch(`/api/admin/reports?status=${status}&page=${page}&limit=${limit}`, FRESH);
}

// status: "resolved" | "dismissed". Closes this one report; it doesn't change what was reported.
export function closeReport(reportId, status) {
  return apiFetch(`/api/admin/reports/${encodeURIComponent(reportId)}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

// Bug and wrong-specs reports

// kind: "bug" | "wrong_specs" | "" (both). { data, page, limit, total }, oldest first. Each has the reporter (null for a
// guest, who may have left a contactEmail), the matched phone, screenshots [{ position, url }] and cameraReportUrl.
export function getBugReports(status, kind, page = 1, limit = 20) {
  return apiFetch(`/api/admin/bug-reports?status=${status}${kind && `&kind=${kind}`}&page=${page}&limit=${limit}`, FRESH);
}

// status: "resolved" | "dismissed".
export function closeBugReport(reportId, status) {
  return apiFetch(`/api/admin/bug-reports/${encodeURIComponent(reportId)}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

// Admin only. issue: { repo, title, body }, sent to GitHub exactly as it is. Returns { issueUrl }.
export function createBugIssue(reportId, issue) {
  return apiFetch(`/api/admin/bug-reports/${encodeURIComponent(reportId)}/issue`, {
    method: "POST",
    body: JSON.stringify(issue),
  });
}

// Users

// query: see usersQuery in pages/AdminPanel/adminPages.js. { data, page, limit, total }, newest first;
// a user: { id, name, email, username, role, createdAt, isDeleted }.
export function getAdminUsers(query) {
  return apiFetch(`/api/admin/users?${query}`, FRESH);
}

// user -> reviewer sends the user an offer to accept (202, { status: "pending" });
// any other change is admin only and takes effect at once.
export function changeUserRole(userId, role) {
  return apiFetch(`/api/admin/users/${encodeURIComponent(userId)}/role`, {
    method: "PATCH",
    body: JSON.stringify({ role }),
  });
}

// Admin only. Anonymises the account and removes the user's reviews.
export function deleteUser(userId) {
  return apiFetch(`/api/admin/users/${encodeURIComponent(userId)}`, { method: "DELETE" });
}

// Admin only. expiresAt: ISO date in the future, or null for a permanent ban.
export function banUser(userId, { reason, expiresAt = null }) {
  return apiFetch(`/api/admin/users/${encodeURIComponent(userId)}/ban`, {
    method: "POST",
    body: JSON.stringify({ reason, expiresAt }),
  });
}

// Admin only. Lifts the user's active ban.
export function unbanUser(userId) {
  return apiFetch(`/api/admin/users/${encodeURIComponent(userId)}/ban`, { method: "DELETE" });
}

// Admin only. Newest first, each with `active` and `bannedByUser`.
export function getAdminBans(limit = 100) {
  return apiFetch(`/api/admin/bans?limit=${limit}`, FRESH);
}

// Reviewer offers, newest first (max 100), each with `offeredByUser`.
export function getPromotionOffers() {
  return apiFetch("/api/admin/promotions", FRESH);
}

// Only the moderator who made the offer, or an admin.
export function cancelPromotionOffer(offerId) {
  return apiFetch(`/api/admin/promotions/${encodeURIComponent(offerId)}`, { method: "DELETE" });
}

// Admin only. [{ id, targetId, targetUser, previousRole, newRole, changedAt, changedBy, changedByUser }]
export function getRoleLog() {
  return apiFetch("/api/admin/role-log", FRESH);
}

// Reviews

// Oldest first, as excerpts.
export function getPendingReviews() {
  return apiFetch("/api/reviews/pending?summary=1", FRESH);
}

// Admin only. Newest first, as excerpts.
export function getHiddenReviews() {
  return apiFetch("/api/reviews/hidden?summary=1", FRESH);
}

// status: "pending" (oldest first) | "hidden" (admin only, newest first). { data, page, limit, total }, as excerpts.
export function getReviewQueue(status, page, limit) {
  return apiFetch(`/api/reviews/${status}?summary=1&page=${page}&limit=${limit}`, FRESH);
}

// Camera submissions

// { data, page, limit, total }, oldest first. Each camera comes with `phone` (brand/model summary),
// `samples` and `videoModes`.
export function getPendingCameras(page = 1, limit = 50) {
  return apiFetch(`/api/cameras/pending?page=${page}&limit=${limit}`, FRESH);
}

// status: "approved" | "rejected". An approval can carry corrected spec fields and a full `videoModes` list,
// a rejection a `reason` for the submitter.
export function reviewCamera(cameraId, status, details = {}) {
  return apiFetch(`/api/cameras/${encodeURIComponent(cameraId)}/review`, {
    method: "PATCH",
    body: JSON.stringify({ ...details, status }),
  });
}

// Sample photos

// { data, page, limit, total }, oldest first, with signed, one-hour URLs.
export async function getPendingMedia(page = 1, limit = 50) {
  const { photos, total } = await apiFetch(`/api/admin/media/pending?page=${page}&limit=${limit}`, FRESH);
  return { data: photos, page, limit, total };
}

// status: "verified" | "deleted" (deleted removes the file). reason: optional, for the uploader.
export function reviewPhoto(id, status, reason) {
  return apiFetch(`/api/admin/media/photos/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ status, reason }),
  });
}

// Model codes

// { data: [{ key, buildModel, createdAt, phone, addedBy: { id, name } | null }], page, limit, total }, newest first.
export function getBuildModels(page = 1, limit = 50) {
  return apiFetch(`/api/admin/build-models?page=${page}&limit=${limit}`, FRESH);
}

export function removeBuildModel(key) {
  return apiFetch(`/api/admin/build-models/${encodeURIComponent(key)}`, { method: "DELETE" });
}

// Accepts exifFocalLength, exifFocalLength35mm, exifAperture, exifIso, exifShutterSpeed, exifDigitalZoom, widthPx, heightPx.
export function updatePhotoMetadata(id, changes) {
  return apiFetch(`/api/admin/media/photos/${encodeURIComponent(id)}/metadata`, {
    method: "PATCH",
    body: JSON.stringify(changes),
  });
}

// Returns { storageUrl, url, ... }; pass storageUrl as a phone's imageUrl.
export function uploadDeviceImage(file) {
  const form = new FormData();
  form.append("file", file);

  return apiFetch("/api/upload/device-image/upload", { method: "POST", body: form });
}
