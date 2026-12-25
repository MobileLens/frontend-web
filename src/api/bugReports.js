import { apiFetch } from "./client";

// The build this page comes from: the commit on the published site, "dev" on a developer's computer.
export const APP_VERSION = import.meta.env.VITE_APP_VERSION ?? "dev";

// Works signed out too. Returns { id, uploadToken }; the token lets the images follow for an hour.
export function sendBugReport(report) {
  return apiFetch("/api/bug-reports", {
    method: "POST",
    body: JSON.stringify({ ...report, source: "web", appVersion: APP_VERSION }),
    keepCache: true,
  });
}

// position: 1-3. Sending one again after a lost answer is safe: the first file stays.
export function uploadScreenshot({ id, uploadToken }, position, file) {
  const form = new FormData();
  form.append("file", file);

  return apiFetch(`/api/upload/bug-reports/${encodeURIComponent(id)}/screenshots/${position}`, {
    method: "POST",
    headers: { "X-Upload-Token": uploadToken },
    body: form,
    keepCache: true,
  });
}
