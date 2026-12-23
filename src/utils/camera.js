import { exactSensorSize, formatDenominatorOf, photoSensorPixels, rawAspectRatio, sensorDiagonalMm } from "./cameraCharts.js";
import { CAMERA_TYPE_LABELS, equivalentFocal } from "./format.js";
import { binnedPixelPitch, formatMp } from "./photoResolutions.js";

// How spec values read everywhere, the same as the iOS app (Models/ValueFormatter.swift):
// 35 mm equivalents: focal length whole ("26 mm"), aperture one decimal ("f/9.2").
// Actual values: focal length up to two decimals ("4.3 mm", "9 mm"); aperture and pixel pitch two
// decimals without a trailing zero but at least one ("f/1.78", "f/2.0", "1.4 µm").
// Ranges have one prefix and unit ("24–240 mm", "f/1.5–2.4").

const FACING_ORDER = { back: 0, front: 1, other: 2 };
const TYPE_ORDER = { wide: 0, ultrawide: 1, tele: 2, macro: 3, other: 4 };

function twoDecimalsTrimmed(value) {
  const text = value.toFixed(2);
  return text.endsWith("0") ? text.slice(0, -1) : text;
}

function upToTwoDecimals(value) {
  return String(Number(value.toFixed(2)));
}

function range(low, high, format) {
  const first = format(low);
  if (high === null || high === undefined) return first;
  const second = format(high);
  return first === second ? first : `${first}–${second}`;
}

// Back cameras first, then by full-frame equivalent focal length (ultra-wide, wide, tele...), unknown last.
export function sortCameras(cameras) {
  return [...cameras].sort((a, b) =>
    (FACING_ORDER[a.facing] - FACING_ORDER[b.facing]) ||
    ((equivalentFocal(a) ?? Number.MAX_VALUE) - (equivalentFocal(b) ?? Number.MAX_VALUE))
  );
}

// Actual aperture: "f/1.8" or "f/1.5–2.4".
export function formatAperture(camera) {
  if (!camera.aperture) return "—";
  return `f/${range(camera.aperture, camera.variableAperture ? camera.apertureNarrow : null, twoDecimalsTrimmed)}`;
}

// Actual focal length: "4.3 mm" or "6.9–19.2 mm".
export function formatFocalLength(camera) {
  if (!camera.focalLengthMm) return "—";
  return `${range(camera.focalLengthMm, camera.opticalZoom ? camera.focalLengthMaxMm : null, upToTwoDecimals)} mm`;
}

// An equivalent worked out from an estimated crop factor is an estimate too, marked "≈" as in the
// Android app.
function asEquivalentOf(camera, text) {
  return camera.cropFactorSource === "estimated" ? `≈${text}` : text;
}

// "24 mm" or "70–200 mm" for zoom lenses, full-frame equivalent; "≈24 mm" when estimated.
export function formatEquivalentFocal(camera) {
  if (!equivalentFocal(camera)) return "—";
  const longest = camera.opticalZoom && camera.focalLengthMaxMm ? camera.focalLengthMaxMm * camera.cropFactor : null;
  return asEquivalentOf(camera, `${range(camera.focalLengthMm * camera.cropFactor, longest, (value) => value.toFixed(0))} mm`);
}

// The f-number times the crop factor: unlike the actual f-number, it says which camera gathers more light.
export function equivalentAperture(camera) {
  return camera.aperture && camera.cropFactor ? camera.aperture * camera.cropFactor : null;
}

export function formatEquivalentAperture(camera) {
  const widest = equivalentAperture(camera);
  if (!widest) return "—";
  const narrowest = camera.variableAperture && camera.apertureNarrow ? camera.apertureNarrow * camera.cropFactor : null;
  return asEquivalentOf(camera, `f/${range(widest, narrowest, (value) => value.toFixed(1))}`);
}

export function formatPixelPitch(camera) {
  return camera.pixelPitchUm ? `${twoDecimalsTrimmed(camera.pixelPitchUm)} µm` : "—";
}

export function formatMegapixels(value) {
  return value ? `${upToTwoDecimals(value)} MP` : "—";
}

// "2.4 µm binned (12.5 MP)", only for a photo size that is an n×n binning of the sensor.
export function formatBinnedPitch(camera) {
  const binned = binnedPixelPitch(camera);
  return binned ? `${twoDecimalsTrimmed(binned.pitchUm)} µm binned (${formatMp(binned.mp)} MP)` : null;
}

// What a photo can be at most: the largest photo size, or the sensor when the sizes are unknown.
export function largestPhotoMp(camera) {
  const sizes = camera.photoResolutionsMp || [];
  return sizes.length ? Math.max(...sizes) : camera.resolutionMp || null;
}

// "Yes" or "No" only for a known zone count; unknown stays unknown, never "No".
export function formatAutofocus(camera) {
  if (camera.afZones === null || camera.afZones === undefined) return "—";
  return camera.afZones > 0 ? "Yes" : "No";
}

export function formatSensorPixels(camera) {
  const pixels = photoSensorPixels(camera);
  return pixels ? `${pixels.width} × ${pixels.height} px` : null;
}

// The sensor's exact size, "9.8 × 7.3 mm"; null when it isn't known. As in the Android app, a size
// worked out from the pixel pitch, crop factor or format is left to the sensor chart.
export function formatSensorDimensions(camera) {
  const exact = exactSensorSize(camera);
  return exact ? `${upToTwoDecimals(exact.width)} × ${upToTwoDecimals(exact.height)} mm` : null;
}

// The stored format as it is (1/1.28", 1"), otherwise an estimate marked with "≈": the backend's
// sensorFormatApprox, so every client shows the same, or the same formula here for older answers
// (the diagonal and the 1/x" naming of cameraCharts.js, which draws the chart).
export function formatSensorSize(camera) {
  const exact = camera.sensorFormat?.trim().replace(/["″”]+$/, "");
  if (exact) return `${exact}"`;
  if (camera.sensorFormatApprox) return `≈${camera.sensorFormatApprox}"`;

  const denominator = formatDenominatorOf(sensorDiagonalMm(camera));
  if (!denominator) return "—";
  return denominator < 1.05
    ? `≈${Number((1 / denominator).toFixed(1))}"`
    : `≈1/${upToTwoDecimals(denominator)}"`;
}

const STANDARD_RATIOS = [["4:3", 4 / 3], ["3:2", 3 / 2], ["16:9", 16 / 9], ["1:1", 1]];

// The stored value or the photo's shape, snapped to a standard ratio when close (1.35:1 reads 4:3).
export function formatAspectRatio(camera) {
  const ratio = rawAspectRatio(camera);
  if (!ratio) return camera.aspectRatio?.trim() || "—";

  const match = STANDARD_RATIOS.find(([, value]) => Math.abs(ratio - value) / value < 0.02);
  return match ? match[0] : `${ratio.toFixed(2)}:1`;
}

// Longer side of the frame -> the name people know. Other sizes are left out of the summary.
const VIDEO_LABELS = [
  { label: "480p", min: 640, max: 854 },
  { label: "720p", min: 1280, max: 1280 },
  { label: "1080p", min: 1920, max: 1920 },
  { label: "1440p", min: 2560, max: 2560 },
  { label: "2.7K", min: 2688, max: 2720 },
  { label: "4K", min: 3840, max: 4096 },
  { label: "5.3K", min: 5280, max: 5344 },
  { label: "5.7K", min: 5728, max: 5792 },
  { label: "6K", min: 6016, max: 6144 },
  { label: "8K", min: 7680, max: 8192 },
];

function videoAspect(mode) {
  const short = Math.min(mode.widthPx, mode.heightPx);
  return short > 0 ? Math.max(mode.widthPx, mode.heightPx) / short : null;
}

// Open gate records the whole (near 4:3) sensor, so it is a large mode: a 4:3 frame narrower than
// Full HD (640×480, 1440×1080) is just a small format, not open gate. A note saying so always counts.
const OPEN_GATE_MIN_SIDE = 1920;

function isOpenGate(mode) {
  const ratio = videoAspect(mode);
  if (ratio === null) return false;
  return /open gate/i.test(mode.note || "") || (ratio <= 1.55 && Math.max(mode.widthPx, mode.heightPx) >= OPEN_GATE_MIN_SIDE);
}

/**
 * The Video lines, as in the mobile apps: from the highest resolution down, a resolution is listed
 * only if it adds a higher frame rate ("4K up to 60 fps", "1080p up to 240 fps"), then the best open
 * gate mode. Returns [{ text, note }].
 */
export function videoSummary(modes) {
  const best = new Map();

  for (const mode of modes || []) {
    const ratio = videoAspect(mode);
    if (isOpenGate(mode) || ratio === null || ratio < 1.7 || ratio > 1.92 || !(mode.fpsMax > 0)) continue;

    const side = Math.max(mode.widthPx, mode.heightPx);
    const index = VIDEO_LABELS.findIndex(({ min, max }) => side >= min && side <= max);
    if (index === -1) continue;

    const fps = Math.round(mode.fpsMax);
    const note = mode.note?.trim() || null;
    const current = best.get(index);

    // Of two modes with the same top rate, the one with a note explains it.
    if (!current || fps > current.fps || (fps === current.fps && !current.note && note)) {
      best.set(index, { fps, note });
    }
  }

  let highestShown = 0;
  const entries = [];

  for (const [index, { fps, note }] of [...best].sort((a, b) => b[0] - a[0])) {
    if (fps <= highestShown) continue;
    highestShown = fps;
    entries.push({ text: `${VIDEO_LABELS[index].label} up to ${fps} fps`, note });
  }

  const pixels = (mode) => mode.widthPx * mode.heightPx;
  const fpsOf = (mode) => (mode.fpsMax > 0 ? mode.fpsMax : 0);
  const openGate = (modes || []).filter(isOpenGate).reduce(
    (top, mode) => (!top || pixels(mode) > pixels(top) || (pixels(mode) === pixels(top) && fpsOf(mode) > fpsOf(top)) ? mode : top),
    null,
  );

  if (openGate) {
    const note = openGate.note?.trim();
    // An unknown frame rate is left out rather than read "up to 0 fps".
    const fps = fpsOf(openGate) ? ` up to ${Math.round(openGate.fpsMax)} fps` : "";
    entries.push({
      text: `Open gate ${openGate.widthPx}×${openGate.heightPx}${fps}`,
      note: note && !/^open gate$/i.test(note) ? note : null,
    });
  }

  return entries;
}

/**
 * Matches cameras of different phones by role: { "back-wide": camera, "back-tele": camera,
 * "back-tele-2": camera, "front-wide": camera, ... }.
 */
export function cameraSlots(cameras) {
  const counts = {};
  const slots = {};

  for (const camera of sortCameras(cameras || [])) {
    const base = `${camera.facing}-${camera.type}`;
    counts[base] = (counts[base] || 0) + 1;
    slots[counts[base] > 1 ? `${base}-${counts[base]}` : base] = camera;
  }

  return slots;
}

const slotKey = (base, row) => (row > 0 ? `${base}-${row + 1}` : base);

// Cost of a lens in a row: how far apart the focal lengths are, in stops of zoom. Unknown fits anywhere.
function focalDistance(camera, reference) {
  const a = equivalentFocal(camera);
  const b = reference && equivalentFocal(reference);
  return a > 0 && b > 0 ? Math.abs(Math.log(a / b)) : 0;
}

// Rows for `lenses` (sorted by focal length) among `rows` (at least as many), order kept, the total
// focal distance as small as possible. Returns the row of each lens.
function nearestRows(lenses, rows) {
  const n = lenses.length;
  const m = rows.length;
  // best[i][j]: cost of placing the first i lenses in the first j rows.
  const best = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(Infinity));
  best[0].fill(0);
  for (let i = 1; i <= n; i += 1) {
    for (let j = i; j <= m; j += 1) {
      best[i][j] = Math.min(best[i][j - 1], best[i - 1][j - 1] + focalDistance(lenses[i - 1], rows[j - 1]));
    }
  }

  const placed = new Array(n);
  for (let i = n, j = m; i > 0; j -= 1) {
    if (best[i][j] !== best[i][j - 1] || j === i) {
      placed[i - 1] = j - 1;
      i -= 1;
    }
  }
  return placed;
}

/**
 * cameraSlots() for the phones of a comparison, with lenses of one type lined up by 35 mm
 * equivalent focal length rather than by rank: next to a phone with 3× and 5× telephotos, a phone
 * with only a 5× has it in the second telephoto row, not the first. With the same number of lenses
 * every phone keeps the order of cameraSlots(). Returns one slots object per phone.
 */
export function comparisonSlots(camerasByPhone) {
  const groups = camerasByPhone.map((cameras) => {
    const byBase = new Map();
    for (const camera of sortCameras(cameras || [])) {
      const base = `${camera.facing}-${camera.type}`;
      byBase.set(base, [...(byBase.get(base) || []), camera]);
    }
    return byBase;
  });
  const slotsByPhone = groups.map(() => ({}));
  const bases = new Set(groups.flatMap((byBase) => [...byBase.keys()]));

  for (const base of bases) {
    const lists = groups.map((byBase) => byBase.get(base) || []);
    // The phone with the most lenses of the type sets the rows (the first such phone on a tie).
    const rows = lists.reduce((most, list) => (list.length > most.length ? list : most), []);

    lists.forEach((list, phone) => {
      const placed = list.length === rows.length ? list.map((_, index) => index) : nearestRows(list, rows);
      list.forEach((camera, index) => {
        slotsByPhone[phone][slotKey(base, placed[index])] = camera;
      });
    });
  }

  return slotsByPhone;
}

function parseSlot(slot) {
  const [facing, type, index = "1"] = slot.split("-");
  return { facing, type, index: Number(index) };
}

export function compareSlots(a, b) {
  const x = parseSlot(a);
  const y = parseSlot(b);
  return (FACING_ORDER[x.facing] - FACING_ORDER[y.facing]) ||
    (TYPE_ORDER[x.type] - TYPE_ORDER[y.type]) ||
    (x.index - y.index);
}

export function slotLabel(slot) {
  const { facing, type, index } = parseSlot(slot);
  const typeLabel = CAMERA_TYPE_LABELS[type] || "Camera";
  const numbered = index > 1 ? `${typeLabel} ${index}` : typeLabel;

  if (facing === "front") return type === "wide" ? "Front camera" : `Front · ${numbered}`;
  if (facing === "other") return `Other · ${numbered}`;
  return numbered;
}
