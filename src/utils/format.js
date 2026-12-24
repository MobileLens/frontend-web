import { formatDigitalZoom, formatShutterSpeed } from "./shotDetails.js";

const releaseDateFormat = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

const releaseMonthFormat = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "short", timeZone: "UTC" });

// Release dates come as YYYY, YYYY-MM or YYYY-MM-DD: "Sep 20, 2024", "May 2012" or "2012".
export function formatReleaseDate(releaseDate) {
  const month = /^\d{4}-\d{2}$/.test(releaseDate);
  if (!month && !/^\d{4}-\d{2}-\d{2}$/.test(releaseDate)) {
    return releaseDate;
  }

  const date = new Date(month ? `${releaseDate}-01` : releaseDate);
  // a well-formed but impossible date ("2024-13-01") is shown as sent, not thrown on
  if (Number.isNaN(date.getTime())) return releaseDate;
  return (month ? releaseMonthFormat : releaseDateFormat).format(date);
}

const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });
const dateTimeFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

function validDate(value) {
  if (value == null || value === "") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

// A timestamp from the API as "Dec 16, 2026"; null when missing or invalid (Intl would throw).
export function formatDate(value) {
  const date = validDate(value);
  return date ? dateFormat.format(date) : null;
}

// "Dec 16, 2026, 3:04 PM"; null when missing or invalid.
export function formatDateTime(value) {
  const date = validDate(value);
  return date ? dateTimeFormat.format(date) : null;
}

export function formatViews(viewCount) {
  const count = Number.isFinite(viewCount) ? viewCount : 0;
  return `${count.toLocaleString("en-US")} ${count === 1 ? "view" : "views"}`;
}

// A phone's views in a list: with the trending order the ones it sorts by ("12 views in 30 days"), otherwise,
// or when the backend doesn't send them yet, all of them.
export function phoneViews(phone, sort) {
  return sort === "trending" && Number.isFinite(phone.recentViewCount)
    ? `${formatViews(phone.recentViewCount)} in 30 days`
    : formatViews(phone.viewCount);
}

// "Apple iPhone 16", or only the part that is known.
export function phoneName(phone) {
  return [phone.brandName, phone.modelName].filter(Boolean).join(" ");
}

export function round(value, digits = 1) {
  return Math.round(value * 10 ** digits) / 10 ** digits;
}

export function formatVideoMode(mode) {
  return `${mode.widthPx}×${mode.heightPx} @ ${round(mode.fpsMax, 2)} fps`;
}

// Full-frame equivalent focal length, rounded to whole millimetres.
export function equivalentFocal(camera) {
  return camera.focalLengthMm && camera.cropFactor ? Math.round(camera.focalLengthMm * camera.cropFactor) : null;
}

export const OIS_LABELS = {
  none: "None",
  optical: "Optical",
  sensor_shift: "Sensor-shift",
};

export const CAMERA_TYPE_LABELS = {
  wide: "Wide (main)",
  ultrawide: "Ultra-wide",
  tele: "Telephoto",
  macro: "Macro",
  other: "Other",
};

// A sample photo's settings: "f/1.88 · 1/120 s · ISO 100 · 2× digital". Shutter and digital zoom
// read as in the photo viewer (shotDetails), so a tile and the viewer never disagree.
export function photoCaption(photo) {
  return [
    photo.exifAperture && `f/${round(photo.exifAperture, 2)}`,
    formatShutterSpeed(photo.exifShutterSpeed),
    photo.exifIso && `ISO ${photo.exifIso}`,
    formatDigitalZoom(photo.exifDigitalZoom),
  ].filter(Boolean).join(" · ");
}

// The camera a sample photo was taken with: "Wide (main)", "Front · Wide (main)".
export function photoCameraLabel(photo) {
  const type = CAMERA_TYPE_LABELS[photo.cameraType] || "Camera";
  return photo.facing === "front" ? `Front · ${type}` : type;
}
