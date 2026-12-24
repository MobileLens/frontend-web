// Camera spec <-> form values. Inputs hold strings; the API takes numbers, booleans and nulls.

import { formatEquivalentFocal } from "../../utils/camera.js";
import { normalizePhotoSizes, photoSizesProblem, sameSize } from "../../utils/photoResolutions.js";

export const REQUIRED_NUMBERS = [
  { key: "focalLengthMm", label: "Focal length (mm)", hint: "0.5–100" },
  { key: "aperture", label: "Aperture (f/)", hint: "0.5–32" },
];

// Empty = unknown. Without a 35 mm equivalent the backend works one out from the sensor (shown with "≈").
// One sent without a source is recorded as the moderator's. A crop factor is never sent: it's ignored.
export const OPTIONAL_NUMBERS = [
  { key: "equivalentFocalLengthMm", label: "35 mm equivalent (mm)", hint: "from the spec sheet, e.g. 24" },
  { key: "pixelPitchUm", label: "Pixel pitch (µm)", hint: "0.1–10, empty = unknown" },
  { key: "resolutionMp", label: "Sensor resolution (MP)", hint: "0.1–500, empty = unknown" },
  { key: "sensorWidthMm", label: "Active sensor width (mm)", hint: "from the spec sheet" },
  { key: "sensorHeightMm", label: "Active sensor height (mm)", hint: "from the spec sheet" },
  { key: "afZones", label: "AF zones", hint: "integer, empty = unknown" },
  { key: "photoWidthPx", label: "Photo width (px)" },
  { key: "photoHeightPx", label: "Photo height (px)" },
];

export const TEXT_FIELDS = [
  { key: "sensorFormat", label: "Sensor format", hint: "e.g. 1/1.28" },
  { key: "sensorModel", label: "Sensor model", hint: "e.g. Sony LYT-900" },
  { key: "aspectRatio", label: "Aspect ratio", hint: "e.g. 4:3" },
];

const asText = (value) => (value === null || value === undefined ? "" : String(value));

const SUPPLIED_SOURCES = { exif: "photo EXIF", manufacturer: "manufacturer", moderator: "moderator" };
const ESTIMATE_SOURCES = { sensor_dimensions: "worked out from sensor size", sensor_estimate: "estimated from pixel pitch" };

// The equivalent a person or a photo gave. One the backend worked out is left out, so the form never
// passes it off as a given one.
function suppliedEquivalent(camera) {
  return camera.equivalentFocalLengthSource in SUPPLIED_SOURCES ? camera.equivalentFocalLengthMm ?? null : null;
}

// Where the equivalent comes from, in words; null when unknown.
export function equivalentSource(camera) {
  const source = camera.equivalentFocalLengthSource;
  return SUPPLIED_SOURCES[source] ?? ESTIMATE_SOURCES[source] ?? null;
}

// "≈24 mm, worked out from sensor size"; null when there is no equivalent.
export function equivalentInUse(camera) {
  const value = camera ? formatEquivalentFocal(camera) : "—";
  return value === "—" ? null : [value, equivalentSource(camera)].filter(Boolean).join(", ");
}

// Worked out rather than given, so a moderator has to decide about it. The same cameras show "≈".
export function isEquivalentApproximate(camera) {
  return camera.equivalenceIsApproximate ?? camera.cropFactorSource === "estimated";
}

// The effective crop factor and where it comes from: "4.42 (calculated)"; null when unknown.
export function formatCropFactor(camera) {
  if (!(camera?.cropFactor > 0)) return null;
  const value = String(Number(camera.cropFactor.toFixed(2)));
  return ["calculated", "estimated"].includes(camera.cropFactorSource) ? `${value} (${camera.cropFactorSource})` : value;
}

export function emptyCameraForm() {
  return cameraToForm({ type: "wide", facing: "back", variableAperture: false, opticalZoom: false });
}

export function cameraToForm(camera) {
  const form = {
    type: camera.type || "wide",
    facing: camera.facing || "back",
    ois: camera.ois || "",
    variableAperture: Boolean(camera.variableAperture),
    apertureNarrow: asText(camera.apertureNarrow),
    opticalZoom: Boolean(camera.opticalZoom),
    focalLengthMaxMm: asText(camera.focalLengthMaxMm),
    note: asText(camera.note),
    // Numbers, not strings: the chip editor keeps the list normalised.
    photoResolutionsMp: normalizePhotoSizes(camera.photoResolutionsMp),
    videoModes: (camera.videoModes || []).map((mode) => ({
      widthPx: asText(mode.widthPx),
      heightPx: asText(mode.heightPx),
      fpsMax: asText(mode.fpsMax),
      note: asText(mode.note),
    })),
  };

  for (const { key } of [...REQUIRED_NUMBERS, ...OPTIONAL_NUMBERS, ...TEXT_FIELDS]) {
    form[key] = asText(key === "equivalentFocalLengthMm" ? suppliedEquivalent(camera) : camera[key]);
  }

  return form;
}

// A number as typed: "1.8" or "1,8" (comma decimal), "4000" or "4,000" (thousands). Empty -> null,
// anything else (two commas, "1e3", "0x10", "12 mm") -> NaN.
export function toNumber(value) {
  let text = String(value ?? "").trim();
  if (text === "") return null;

  if (/^-?\d{1,3}(,\d{3})+$/.test(text)) text = text.replaceAll(",", "");
  else text = text.replace(",", ".");

  return /^-?(\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : NaN;
}

// The saved camera in the shape formToCamera() builds, to tell which fields were edited.
function savedSpec(camera) {
  const saved = {
    type: camera.type,
    facing: camera.facing,
    ois: camera.ois || null,
    variableAperture: Boolean(camera.variableAperture),
    opticalZoom: Boolean(camera.opticalZoom),
    apertureNarrow: camera.variableAperture ? camera.apertureNarrow ?? null : null,
    focalLengthMaxMm: camera.opticalZoom ? camera.focalLengthMaxMm ?? null : null,
    note: camera.note?.trim() || null,
    photoResolutionsMp: normalizePhotoSizes(camera.photoResolutionsMp),
    videoModes: (camera.videoModes || []).map(({ widthPx, heightPx, fpsMax, note }) => ({
      widthPx, heightPx, fpsMax, note: note?.trim() || null,
    })),
  };
  for (const { key } of [...REQUIRED_NUMBERS, ...OPTIONAL_NUMBERS]) saved[key] = camera[key] ?? null;
  for (const { key } of TEXT_FIELDS) saved[key] = camera[key]?.trim() || null;
  saved.equivalentFocalLengthMm = suppliedEquivalent(camera);
  return saved;
}

const hasModeDetails = (mode) => mode.widthPx != null || mode.binningFactor != null || mode.isDefault;

// An edited size list for a camera whose photo modes have pixel sizes, binning or a default: the modes
// still listed keep those details, a new size has only its MP. Without details the plain list is enough.
function photoSizeChanges(sizes, modes = []) {
  if (!modes.some(hasModeDetails)) return { photoResolutionsMp: sizes };

  const kept = modes.filter((mode) => sizes.some((size) => sameSize(size, mode.resolutionMp)));
  const added = sizes.filter((size) => !modes.some((mode) => sameSize(size, mode.resolutionMp)));
  return { photoModes: [...kept, ...added.map((resolutionMp) => ({ resolutionMp }))] };
}

/**
 * { spec } ready for the API, or { error } describing the first bad field. Ranges are checked by the backend.
 * With the saved `camera`, spec holds only the edited fields ({} when there are none): the form shows some
 * values rounded or simplified, and sending those back would overwrite the exact ones.
 */
export function formToCamera(form, camera) {
  const spec = {
    type: form.type,
    facing: form.facing,
    ois: form.ois || null,
    variableAperture: form.variableAperture,
    opticalZoom: form.opticalZoom,
    apertureNarrow: null,
    focalLengthMaxMm: null,
    note: form.note.trim() || null,
  };

  for (const { key, label } of REQUIRED_NUMBERS) {
    const number = toNumber(form[key]);
    if (number === null || Number.isNaN(number)) return { error: `${label} is required and must be a number.` };
    spec[key] = number;
  }

  for (const { key, label } of OPTIONAL_NUMBERS) {
    const number = toNumber(form[key]);
    if (Number.isNaN(number)) return { error: `${label} must be a number.` };
    spec[key] = number;
  }

  if ((spec.sensorWidthMm === null) !== (spec.sensorHeightMm === null)) {
    return { error: "Enter both the sensor width and height, or neither." };
  }

  for (const { key } of TEXT_FIELDS) {
    spec[key] = form[key].trim() || null;
  }

  // The full list replaces the saved one; [] marks the sizes as unknown. activeResolutionMp is
  // derived by the backend now and never sent.
  const photoSizes = normalizePhotoSizes(form.photoResolutionsMp);
  const photoProblem = photoSizesProblem(photoSizes, spec.resolutionMp);
  if (photoProblem) return { error: `Photo sizes: ${photoProblem}` };
  spec.photoResolutionsMp = photoSizes;

  if (form.variableAperture) {
    const number = toNumber(form.apertureNarrow);
    if (number === null || Number.isNaN(number)) return { error: "Narrowest aperture is required for a variable aperture." };
    spec.apertureNarrow = number;
  }

  if (form.opticalZoom) {
    const number = toNumber(form.focalLengthMaxMm);
    if (number === null || Number.isNaN(number)) return { error: "Longest focal length is required for an optical zoom." };
    spec.focalLengthMaxMm = number;
  }

  spec.videoModes = [];

  for (const [index, mode] of form.videoModes.entries()) {
    const values = [toNumber(mode.widthPx), toNumber(mode.heightPx), toNumber(mode.fpsMax)];
    if (values.some((value) => value === null || Number.isNaN(value))) {
      return { error: `Video mode ${index + 1} needs a width, height and frame rate.` };
    }

    const [widthPx, heightPx, fpsMax] = values;
    spec.videoModes.push({ widthPx, heightPx, fpsMax, note: mode.note.trim() || null });
  }

  if (!camera) return { spec };

  const saved = savedSpec(camera);
  const changes = Object.fromEntries(
    Object.entries(spec).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(saved[key])),
  );
  if (changes.photoResolutionsMp) {
    const { photoResolutionsMp, ...others } = changes;
    return { spec: { ...others, ...photoSizeChanges(photoResolutionsMp, camera.photoModes) } };
  }
  return { spec: changes };
}
