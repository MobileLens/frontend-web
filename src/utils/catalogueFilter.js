// The catalogue's filter, the same as in the mobile apps (iOS: Models/PhoneFilter.swift): required
// lenses, per-lens options, "any rear lens", "all rear lenses" and the front camera, sent to
// POST /api/smartphones/search. Focal lengths and apertures are 35 mm equivalents.

export const OPTIONAL_LENSES = ["ultrawide", "tele", "macro"];

export const LENS_LABELS = { wide: "Wide", ultrawide: "Ultra-wide", tele: "Telephoto", macro: "Macro" };

export const SORT_OPTIONS = [
  { value: "name", label: "Name (A–Z)" },
  { value: "brand", label: "Brand" },
  { value: "trending", label: "Most viewed" },
  { value: "new", label: "Newest" },
];

export const STABILISATION_OPTIONS = [
  { value: "optical", label: "Optical" },
  { value: "sensor_shift", label: "Sensor-shift" },
];

const VIDEO_WIDTH_LABELS = { 854: "480p", 1280: "720p", 1920: "1080p", 3840: "4K", 7680: "8K" };
const VIDEO_WIDTHS = [854, 1280, 1920, 3840, 7680];
const VIDEO_FPS = [30, 60, 120, 240, 480, 960, 1920];

const steps = (from, through, by) => {
  const values = [];
  for (let value = from; value <= through; value += by) values.push(value);
  return values;
};

const FOCAL_GRID = [...steps(1, 100, 1), ...steps(105, 500, 5)];
const APERTURE_STOPS = [4, 4.5, 5, 5.6, 6.3, 7.1, 8, 9, 10, 11, 13, 14, 16, 18, 20, 22];
const APERTURE_GRID = [2.8, 3.2, 3.5, ...APERTURE_STOPS, 25, 29, 32, 36, 40, 45, 51, 57, 64];
const SENSOR_FORMATS = [3.4, 3.2, 3, 2.8, 2.76, 2.55, 2.5, 2.4, 2, 1.95, 1.76, 1.7, 1.56, 1.5, 1.43, 1.4, 1.33, 1.31, 1.3, 1.28, 1.14, 1.12, 1];
const SENSOR_GRID = [...SENSOR_FORMATS, 3.6, 4, 4.4, 5].sort((a, b) => a - b);
const RESOLUTION_PRESETS = [12, 48, 50, 108, 200];
const RESOLUTION_GRID = [2, 5, 8, ...RESOLUTION_PRESETS];

const FALLBACK_FOCALS = {
  wide: steps(20, 40, 1),
  ultrawide: steps(10, 24, 1),
  tele: [...steps(24, 100, 1), ...steps(105, 300, 5)],
  macro: [...steps(12, 100, 1), ...steps(105, 150, 5)],
  front: steps(10, 40, 1),
};

// One value picked as both ends means that value, give or take these.
const FOCAL_TOLERANCE = 0.5;
const APERTURE_STOP_FACTOR = 2 ** (1 / 12);
// Sensor sizes are rounded classes (a 1/1.56" sensor is sold as a 1/1.5" one, some are estimated
// from the crop factor), so each bound is widened by 5 %, as the Android app does.
const SENSOR_ROUNDING = 0.05;
// A resolution maximum takes in sensors a little over it: 12 MP means up to 12.5 MP.
const RESOLUTION_TOLERANCE = 0.5;

export const EMPTY_FILTER = {
  brands: [],
  allPhones: false, // the catalogue shows verified phones unless asked for all
  releaseFrom: "",
  releaseTo: "",
  lenses: [], // lenses the phone must have besides the wide one
  lens: {}, // options per lens: { wide: { focalMin, ... }, ... }
  anyZoom: false,
  anyVariable: false,
  anyVideo: {},
  allVideo: {},
  front: {},
  twoFront: false,
};

function isEmptyValue(value) {
  if (value === null || value === undefined || value === "" || value === false) return true;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "object") return Object.values(value).every(isEmptyValue);
  return false;
}

function prune(value) {
  if (Array.isArray(value) || typeof value !== "object" || value === null) return value;

  return Object.fromEntries(
    Object.entries(value).filter(([, item]) => !isEmptyValue(item)).map(([key, item]) => [key, prune(item)]),
  );
}

// The `f` URL parameter <-> a filter. Only what differs from the default goes in the URL.
export function encodeFilter(filter) {
  const pruned = prune(filter);
  return Object.keys(pruned).length > 0 ? JSON.stringify(pruned) : "";
}

const isPlainObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const CONSTRAINT_NUMBERS = ["focalMin", "focalMax", "apertureMin", "apertureMax", "sensorFrom", "sensorTo", "resolutionMin", "resolutionMax"];

function cleanVideo(value) {
  const video = {};
  if (!isPlainObject(value)) return video;
  for (const key of ["width", "fps"]) {
    if (Number.isFinite(value[key])) video[key] = value[key];
  }
  return video;
}

function cleanConstraint(value) {
  const constraint = {};
  if (!isPlainObject(value)) return constraint;
  for (const key of CONSTRAINT_NUMBERS) {
    if (Number.isFinite(value[key])) constraint[key] = value[key];
  }
  if (Array.isArray(value.ois)) constraint.ois = value.ois.filter((item) => typeof item === "string");
  if (value.variable === true) constraint.variable = true;
  if (value.zoom === true) constraint.zoom = true;
  if (value.video !== undefined) constraint.video = cleanVideo(value.video);
  return constraint;
}

// The URL can hold anything (an old link, a hand edit), so every value is checked against the
// shape the filter code expects; anything else falls back to the default instead of crashing the page.
export function decodeFilter(text) {
  if (!text) return EMPTY_FILTER;

  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return EMPTY_FILTER;
  }
  if (!isPlainObject(raw)) return EMPTY_FILTER;

  const lens = {};
  if (isPlainObject(raw.lens)) {
    for (const kind of ["wide", ...OPTIONAL_LENSES]) {
      if (raw.lens[kind] !== undefined) lens[kind] = cleanConstraint(raw.lens[kind]);
    }
  }
  const text_ = (value) => (typeof value === "string" ? value : "");

  return {
    brands: Array.isArray(raw.brands)
      ? raw.brands.filter((id) => typeof id === "string" || Number.isFinite(id))
      : [],
    allPhones: raw.allPhones === true,
    releaseFrom: text_(raw.releaseFrom),
    releaseTo: text_(raw.releaseTo),
    lenses: Array.isArray(raw.lenses) ? raw.lenses.filter((item) => OPTIONAL_LENSES.includes(item)) : [],
    lens,
    anyZoom: raw.anyZoom === true,
    anyVariable: raw.anyVariable === true,
    anyVideo: cleanVideo(raw.anyVideo),
    allVideo: cleanVideo(raw.allVideo),
    front: cleanConstraint(raw.front),
    twoFront: raw.twoFront === true,
  };
}

// A catalogue link with these filters set, e.g. browseUrl({ brands: [id] }).
export function browseUrl(filter) {
  return `/browse?f=${encodeURIComponent(encodeFilter({ ...EMPTY_FILTER, ...filter }))}`;
}

// 1.5 * 1.05 is 1.5750000000000002 in floating point; the request carries 1.575.
const roundSensor = (value) => Math.round(value * 10000) / 10000;

function cameraBody({ type, facing, constraint: c }) {
  const body = { facing };
  if (type) body.type = type;

  if (c.focalMin != null && c.focalMin === c.focalMax) {
    body.eqFocalMin = Math.max(c.focalMin - FOCAL_TOLERANCE, 0);
    body.eqFocalMax = c.focalMin + FOCAL_TOLERANCE;
  } else {
    if (c.focalMin != null) body.eqFocalMin = c.focalMin;
    if (c.focalMax != null) body.eqFocalMax = c.focalMax;
  }

  if (c.apertureMin != null && c.apertureMin === c.apertureMax) {
    body.eqApertureMin = c.apertureMin / APERTURE_STOP_FACTOR;
    body.eqApertureMax = c.apertureMin * APERTURE_STOP_FACTOR;
  } else {
    if (c.apertureMin != null) body.eqApertureMin = c.apertureMin;
    if (c.apertureMax != null) body.eqApertureMax = c.apertureMax;
  }

  // The smallest sensor has the largest denominator.
  if (c.sensorTo != null) body.sensorDenominatorMin = roundSensor(c.sensorTo * (1 - SENSOR_ROUNDING));
  if (c.sensorFrom != null) body.sensorDenominatorMax = roundSensor(c.sensorFrom * (1 + SENSOR_ROUNDING));

  if (c.resolutionMin != null) body.resolutionMin = c.resolutionMin;
  if (c.resolutionMax != null) body.resolutionMax = c.resolutionMax + RESOLUTION_TOLERANCE;
  if (c.ois?.length) body.ois = c.ois;
  if (c.variable) body.variableAperture = true;
  if (c.zoom) body.opticalZoom = true;
  if (c.video?.width != null) body.videoMinWidth = c.video.width;
  if (c.video?.fps != null) body.videoMinFps = c.video.fps;

  return body;
}

// The cameras the phone must have: the wide lens when it has options, every required lens (even
// without options: "has this lens"), then one entry per "any rear lens" option and the front camera.
function cameraConditions(filter) {
  const conditions = [];
  const wide = filter.lens.wide || {};

  if (!isEmptyValue(wide)) conditions.push({ type: "wide", facing: "back", constraint: wide });
  for (const lens of OPTIONAL_LENSES) {
    if (filter.lenses.includes(lens)) conditions.push({ type: lens, facing: "back", constraint: filter.lens[lens] || {} });
  }
  if (filter.anyZoom) conditions.push({ facing: "back", constraint: { zoom: true } });
  if (filter.anyVariable) conditions.push({ facing: "back", constraint: { variable: true } });
  if (!isEmptyValue(filter.anyVideo)) conditions.push({ facing: "back", constraint: { video: filter.anyVideo } });
  if (!isEmptyValue(filter.front)) conditions.push({ facing: "front", constraint: filter.front });

  return conditions;
}

export function searchBody(filter, { q = "", sort = "name", page = 1, limit = 24 } = {}) {
  const body = { sort, page, limit };
  const cameras = cameraConditions(filter).map(cameraBody);

  if (q) body.q = q;
  if (filter.brands.length > 0) body.brandIds = filter.brands;
  if (!filter.allPhones) body.verified = true;
  if (filter.releaseFrom) body.releaseFrom = filter.releaseFrom;
  if (filter.releaseTo) body.releaseTo = filter.releaseTo;
  if (cameras.length > 0) body.cameras = cameras;
  if (filter.twoFront) body.frontCameraCountMin = 2;

  if (!isEmptyValue(filter.allVideo)) {
    body.allBackCamerasVideo = {};
    if (filter.allVideo.width != null) body.allBackCamerasVideo.minWidth = filter.allVideo.width;
    if (filter.allVideo.fps != null) body.allBackCamerasVideo.minFps = filter.allVideo.fps;
  }

  return body;
}

// What the dropdowns offer: the catalogue's range for the lens type, rounded outward to the grid,
// plus any value selected outside it.

function outward(grid, low, high) {
  if (low == null || high == null) return null;
  const start = [...grid].reverse().find((value) => value <= low) ?? grid[0];
  const end = grid.find((value) => value >= Math.max(high, low)) ?? grid[grid.length - 1];
  return grid.filter((value) => value >= start && value <= end);
}

function keeping(values, selected) {
  const missing = selected.filter((value) => value != null && !values.includes(value));
  return missing.length > 0 ? [...values, ...missing].sort((a, b) => a - b) : values;
}

export function videoValues(maxFpsByWidth) {
  const known = Object.entries(maxFpsByWidth || {}).filter(([, fps]) => fps != null);
  const byWidth = known.length > 0 ? Object.fromEntries(known) : null;

  return {
    widths: byWidth ? Object.keys(byWidth).map(Number).sort((a, b) => a - b) : VIDEO_WIDTHS,
    // Frame rates for the chosen resolution (no choice: the overall maximum).
    frameRates(width) {
      if (!byWidth) return VIDEO_FPS;
      const limit = width != null ? byWidth[width] : Math.max(...Object.values(byWidth));
      return limit == null ? [] : VIDEO_FPS.filter((fps) => fps <= limit);
    },
  };
}

function facetFor(kind, facets) {
  const facet = kind === "front" ? facets?.front : facets?.types?.[kind];
  return facet && facet.count > 0 ? facet : null;
}

export function lensValues(kind, facets, constraint = {}) {
  const facet = facetFor(kind, facets);

  return {
    focals: keeping(outward(FOCAL_GRID, facet?.eqFocalMin, facet?.eqFocalMax) ?? FALLBACK_FOCALS[kind], [constraint.focalMin, constraint.focalMax]),
    apertures: keeping(outward(APERTURE_GRID, facet?.eqApertureMin, facet?.eqApertureMax) ?? APERTURE_STOPS, [constraint.apertureMin, constraint.apertureMax]),
    // from the smallest sensor to the largest
    sensors: keeping(outward(SENSOR_GRID, facet?.sensorDenominatorMin, facet?.sensorDenominatorMax) ?? SENSOR_FORMATS, [constraint.sensorFrom, constraint.sensorTo]).slice().sort((a, b) => b - a),
    resolutions: keeping(outward(RESOLUTION_GRID, facet?.resolutionMpMin, facet?.resolutionMpMax) ?? RESOLUTION_PRESETS, [constraint.resolutionMin, constraint.resolutionMax]),
    video: videoValues(facet?.videoMaxFpsByWidth),
  };
}

// Video on any rear lens: per resolution the highest frame rate over every rear type.
export function anyLensVideoValues(facets) {
  const merged = {};

  for (const facet of Object.values(facets?.types || {})) {
    if (facet.count === 0) continue;
    for (const [width, fps] of Object.entries(facet.videoMaxFpsByWidth || {})) {
      if (fps != null) merged[width] = Math.max(merged[width] ?? 0, fps);
    }
  }

  return videoValues(merged);
}

// Video on every rear lens: per resolution the smaller of the wide and ultra-wide maxima. A resolution
// only one of them records is not offered: the other lens can't film it. A type with no video data
// at all is left out rather than emptying the list.
export function everyLensVideoValues(facets) {
  let merged = null;

  for (const kind of ["wide", "ultrawide"]) {
    const known = Object.entries(facetFor(kind, facets)?.videoMaxFpsByWidth || {}).filter(([, fps]) => fps != null);
    if (known.length === 0) continue;
    const byWidth = Object.fromEntries(known);
    merged = merged == null
      ? byWidth
      : Object.fromEntries(Object.entries(merged).filter(([width]) => width in byWidth).map(([width, fps]) => [width, Math.min(fps, byWidth[width])]));
  }

  // Known on both, but no resolution in common: nothing to offer (not the unknown-data defaults).
  if (merged != null && Object.keys(merged).length === 0) return { widths: [], frameRates: () => [] };
  return videoValues(merged || {});
}

// A range never turns around: moving one end past the other brings the other along.
export function withMin(constraint, minKey, maxKey, value) {
  const next = { ...constraint, [minKey]: value };
  if (value != null && next[maxKey] != null && value > next[maxKey]) next[maxKey] = value;
  return next;
}

export function withMax(constraint, minKey, maxKey, value) {
  const next = { ...constraint, [maxKey]: value };
  if (value != null && next[minKey] != null && value < next[minKey]) next[minKey] = value;
  return next;
}

// Sensor "From" is the smallest sensor, so its denominator is the larger one.
export function withSensorFrom(constraint, value) {
  const next = { ...constraint, sensorFrom: value };
  if (value != null && next.sensorTo != null && value < next.sensorTo) next.sensorTo = value;
  return next;
}

export function withSensorTo(constraint, value) {
  const next = { ...constraint, sensorTo: value };
  if (value != null && next.sensorFrom != null && value > next.sensorFrom) next.sensorFrom = value;
  return next;
}

// A lower frame rate is kept only if the chosen resolution can reach it.
export function withVideoWidth(requirement, width, values) {
  const next = { ...requirement, width };
  const highest = values.frameRates(width).at(-1);
  if (next.fps != null && highest != null && next.fps > highest) next.fps = highest;
  return next;
}

// Sliders, as in the Android app (CatalogueFilterOptions.kt): one position per stop, and a handle
// at either end of a range slider leaves that side open (null).

export function stopIndexOf(stops, value) {
  let best = 0;
  stops.forEach((stop, index) => {
    if (Math.abs(stop - value) < Math.abs(stops[best] - value)) best = index;
  });
  return best;
}

// The handles' positions for a range: [first, last].
export function stopRange(stops, start, end) {
  return [start == null ? 0 : stopIndexOf(stops, start), end == null ? stops.length - 1 : stopIndexOf(stops, end)];
}

// The values at the handles, start to end; null for a side at the slider's end.
export function stopRangeValues(stops, first, last) {
  return [first > 0 ? stops[first] : null, last < stops.length - 1 ? stops[last] : null];
}

// Quick presets, the Android app's (CatalogueFilterPresets.kt): common queries in one tap.
// `lens` sets options of a lens (a lens other than the wide one is then required too), `lenses`
// only requires lenses, `allVideo` sets the video every rear lens must film.

export const FILTER_PRESETS = [
  { id: "largeMainSensor", label: 'Main sensor ≥ 1/1.5"', lens: { wide: { sensorFrom: 1.5 } } },
  { id: "variableMain", label: "Var. aperture (main)", lens: { wide: { variable: true } } },
  { id: "threeCameras", label: "UW + wide + tele", lenses: ["ultrawide", "tele"] },
  { id: "longTele", label: "Tele ≥ 100 mm", lens: { tele: { focalMin: 100 } } },
  { id: "largeTeleSensor", label: 'Tele sensor ≥ 1/2"', lens: { tele: { sensorFrom: 2 } } },
  { id: "allRear4k60", label: "4K60 on all rear", allVideo: { width: 3840, fps: 60 } },
];

const presetLenses = (preset) => [
  ...(preset.lenses || []),
  ...Object.keys(preset.lens || {}).filter((kind) => kind !== "wide"),
];

const hasOptions = (preset, kind, constraint = {}) =>
  Object.entries(preset.lens?.[kind] || {}).every(([key, value]) => constraint[key] === value);

// A lens's options all set by other presets that are on: what a preset that only requires the lens
// may find there. A focal length the user picked is their own filter, and that preset stays off.
function explainedByOtherPresets(preset, kind, filter) {
  const constraint = filter.lens[kind] || {};
  return Object.entries(prune(constraint)).every(([key, value]) =>
    FILTER_PRESETS.some((other) => other !== preset && other.lens?.[kind]?.[key] === value && hasOptions(other, kind, constraint)),
  );
}

export function isPresetActive(preset, filter) {
  if (preset.allVideo) {
    return filter.allVideo.width === preset.allVideo.width && filter.allVideo.fps === preset.allVideo.fps;
  }
  if (!presetLenses(preset).every((kind) => filter.lenses.includes(kind))) return false;
  if (!Object.keys(preset.lens || {}).every((kind) => hasOptions(preset, kind, filter.lens[kind]))) return false;
  return (preset.lenses || []).every((kind) => explainedByOtherPresets(preset, kind, filter));
}

// A preset bound that would turn a range around clears the user's opposite bound.
function withPresetOption(constraint, key, value) {
  const next = { ...constraint, [key]: value };
  if (key === "focalMin" && next.focalMax != null && next.focalMax < value) delete next.focalMax;
  if (key === "sensorFrom" && next.sensorTo != null && next.sensorTo > value) delete next.sensorTo;
  return next;
}

function withoutLens(filter, kind) {
  const lens = { ...filter.lens };
  delete lens[kind];
  return { ...filter, lens, lenses: filter.lenses.filter((item) => item !== kind) };
}

function presetOn(preset, filter) {
  if (preset.allVideo) return { ...filter, allVideo: { ...preset.allVideo } };

  const lens = { ...filter.lens };
  for (const [kind, options] of Object.entries(preset.lens || {})) {
    lens[kind] = Object.entries(options).reduce((constraint, [key, value]) => withPresetOption(constraint, key, value), lens[kind] || {});
  }
  const lenses = [...filter.lenses];
  for (const kind of presetLenses(preset)) {
    if (!lenses.includes(kind)) lenses.push(kind);
  }
  return { ...filter, lens, lenses: OPTIONAL_LENSES.filter((kind) => lenses.includes(kind)) };
}

// Takes away only what the preset set. A lens left with no options goes, unless another preset
// that is on still wants it.
function presetOff(preset, filter) {
  if (preset.allVideo) return { ...filter, allVideo: {} };

  let next = { ...filter, lens: { ...filter.lens } };
  for (const [kind, options] of Object.entries(preset.lens || {})) {
    const constraint = { ...next.lens[kind] };
    for (const key of Object.keys(options)) delete constraint[key];
    next.lens[kind] = constraint;
  }

  for (const kind of [...new Set(["wide", ...presetLenses(preset)])]) {
    if (!isEmptyValue(next.lens[kind])) continue;
    const wanted = FILTER_PRESETS.some((other) => other !== preset && presetLenses(other).includes(kind) && isPresetActive(other, filter));
    if (kind === "wide") {
      delete next.lens.wide;
    } else if (!wanted) {
      next = withoutLens(next, kind);
    }
  }
  return next;
}

// Turns a preset on or off. A tap that can't turn it on (the lenses it would require already carry
// the user's own options) changes nothing, instead of lighting up over the user's choice.
export function togglePreset(preset, filter) {
  if (isPresetActive(preset, filter)) return presetOff(preset, filter);
  const next = presetOn(preset, filter);
  return isPresetActive(preset, next) ? next : filter;
}

// Labels

export const focalLabel = (value) => `${value} mm`;
export const apertureLabel = (value) => `f/${value.toFixed(1)}`;
export const sensorLabel = (value) => (value === 1 ? '1"' : `1/${value}"`);
export const resolutionLabel = (value) => `${value} MP`;
export const videoWidthLabel = (value) => VIDEO_WIDTH_LABELS[value] || `${value} px`;

export function bounds(min, max, format, { below = "≤ ", above = "≥ " } = {}) {
  if (min != null && max != null) return min === max ? format(min) : `${format(min)}–${format(max)}`;
  if (min != null) return `${above}${format(min)}`;
  if (max != null) return `${below}${format(max)}`;
  return null;
}

export function videoSummary(video = {}) {
  if (video.width != null && video.fps != null) return `${videoWidthLabel(video.width)} · ${video.fps} fps`;
  if (video.width != null) return videoWidthLabel(video.width);
  if (video.fps != null) return `≥ ${video.fps} fps`;
  return null;
}

function constraintSummary(c = {}) {
  return [
    bounds(c.focalMin, c.focalMax, focalLabel),
    bounds(c.apertureMin, c.apertureMax, apertureLabel, { below: "up to ", above: "from " }),
    bounds(c.sensorFrom, c.sensorTo, sensorLabel),
    bounds(c.resolutionMin, c.resolutionMax, resolutionLabel),
    c.ois?.length && STABILISATION_OPTIONS.filter((option) => c.ois.includes(option.value)).map((option) => option.label).join("/"),
    videoSummary(c.video),
    c.variable && "variable aperture",
    c.zoom && "variable focal length",
  ].filter(Boolean).join(", ");
}

/**
 * The active filters as removable chips: [{ key, label, remove(filter) -> filter }].
 * The count of chips is the number on the mobile "Filters" button.
 */
export function filterChips(filter, brandNames) {
  const chips = [];
  const add = (key, label, remove) => chips.push({ key, label, remove });

  for (const id of filter.brands) {
    add(`brand-${id}`, brandNames.get(id) || "Brand", (f) => ({ ...f, brands: f.brands.filter((item) => item !== id) }));
  }
  if (filter.allPhones) add("all", "Unverified included", (f) => ({ ...f, allPhones: false }));
  if (filter.releaseFrom) add("from", `Released from ${filter.releaseFrom}`, (f) => ({ ...f, releaseFrom: "" }));
  if (filter.releaseTo) add("to", `Released until ${filter.releaseTo}`, (f) => ({ ...f, releaseTo: "" }));

  const withoutLens = (f, lens) => {
    const rest = { ...f.lens };
    delete rest[lens];
    return { ...f, lens: rest };
  };

  for (const lens of ["wide", ...OPTIONAL_LENSES]) {
    const required = filter.lenses.includes(lens);
    const summary = constraintSummary(filter.lens[lens]);

    if (required || (lens === "wide" && summary)) {
      add(
        `lens-${lens}`,
        `${LENS_LABELS[lens]}${summary ? `: ${summary}` : " lens"}`,
        (f) => ({ ...withoutLens(f, lens), lenses: f.lenses.filter((item) => item !== lens) }),
      );
    }
  }

  if (filter.anyZoom) add("anyZoom", "Variable focal length", (f) => ({ ...f, anyZoom: false }));
  if (filter.anyVariable) add("anyVariable", "Variable aperture", (f) => ({ ...f, anyVariable: false }));
  if (videoSummary(filter.anyVideo)) add("anyVideo", `Video: ${videoSummary(filter.anyVideo)}`, (f) => ({ ...f, anyVideo: {} }));
  if (videoSummary(filter.allVideo)) add("allVideo", `Every rear lens: ${videoSummary(filter.allVideo)}`, (f) => ({ ...f, allVideo: {} }));
  if (constraintSummary(filter.front)) add("front", `Front: ${constraintSummary(filter.front)}`, (f) => ({ ...f, front: {} }));
  if (filter.twoFront) add("twoFront", "Two or more front cameras", (f) => ({ ...f, twoFront: false }));

  return chips;
}
