// The data behind the camera charts, the same rules as the Android app (ComparisonChartData.kt,
// VisualSpecDiagrams.kt, SameFraming.kt, SensorSize.kt). No imports, so `node --test` can run the
// tests without a bundler.

const FULL_FRAME_DIAGONAL_MM = 43.27;
const DEFAULT_ASPECT_RATIO = 4 / 3;
const PHOTO_MP_TOLERANCE = 0.05;

/** A 1"-type sensor (3:2, Sony IMX989 / RX100 class), the reference box of the size diagram. */
export const ONE_INCH_SENSOR = { width: 13.2, height: 8.8 };

const positive = (value) => typeof value === "number" && Number.isFinite(value) && value > 0;

// ---------------------------------------------------------------------------------------------
// 35 mm equivalents

/** { short, long } in mm; long only for a zoom lens. Null without a focal length or crop factor. */
export function equivalentFocalSpan(camera) {
  if (!positive(camera?.focalLengthMm) || !positive(camera?.cropFactor)) return null;
  const short = camera.focalLengthMm * camera.cropFactor;
  const long = camera.opticalZoom && positive(camera.focalLengthMaxMm) ? camera.focalLengthMaxMm * camera.cropFactor : null;
  return { short, long: long && long > short ? long : null };
}

/** { wide, narrow } f-numbers; narrow only for a variable aperture. */
export function equivalentApertureSpan(camera) {
  if (!positive(camera?.aperture) || !positive(camera?.cropFactor)) return null;
  const wide = camera.aperture * camera.cropFactor;
  const narrow = camera.variableAperture && positive(camera.apertureNarrow) ? camera.apertureNarrow * camera.cropFactor : null;
  return { wide, narrow: narrow && narrow > wide ? narrow : null };
}

// ---------------------------------------------------------------------------------------------
// Focal length × aperture chart

export const FOCAL_TICKS = [12.5, 25, 50, 100, 200];
export const APERTURE_TICKS = [0.5, 0.7, 1, 1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22, 32, 45, 64, 90, 128, 180, 256];

const FOCAL_LOWER = 12.5;
const FOCAL_UPPER = 300;
const FOCAL_MIN_UPPER = 50;
const MARGIN = 1.15;
const STOP_TOLERANCE = 1.02;
const MIN_APERTURE_STOPS = 2;

// f/5.6 is really 2^2.5 = 5.66: the marked stops are rounded.
const trueStop = (nominal) => 2 ** (Math.round(2 * Math.log2(nominal)) / 2);

/**
 * 12.5 … 300 mm; a lens outside that range widens the axis with a 15 % margin. Never narrower
 * than 50 mm at the top, and fitted to the lenses so wide-only comparisons don't stretch to 300 mm.
 */
export function focalDomain(values) {
  if (values.length === 0) return [FOCAL_LOWER, FOCAL_UPPER];
  const shortest = Math.min(...values);
  const longest = Math.max(...values);
  const lower = shortest < FOCAL_LOWER ? shortest / MARGIN : FOCAL_LOWER;
  const upper = longest > FOCAL_UPPER / MARGIN
    ? (longest > FOCAL_UPPER ? longest * MARGIN : FOCAL_UPPER)
    : Math.max(longest * MARGIN, FOCAL_MIN_UPPER);
  return [lower, Math.max(upper, lower * 2)];
}

/**
 * From the full stop at or below the brightest aperture to the one at or above the darkest, at
 * least two stops tall. f/2.8 … f/16 when there are no lenses.
 */
export function apertureDomain(values) {
  const last = APERTURE_TICKS.length - 1;
  let low;
  let high;

  if (values.length) {
    const brightest = Math.min(...values);
    const darkest = Math.max(...values);
    low = APERTURE_TICKS.findLastIndex((stop) => trueStop(stop) <= brightest * STOP_TOLERANCE);
    high = APERTURE_TICKS.findIndex((stop) => trueStop(stop) >= darkest / STOP_TOLERANCE);
    if (low < 0) low = 0;
    if (high < 0) high = last;
  } else {
    low = APERTURE_TICKS.indexOf(2.8);
    high = APERTURE_TICKS.indexOf(16);
  }

  high = Math.max(high, low);
  if (high - low < MIN_APERTURE_STOPS) {
    high = Math.min(low + MIN_APERTURE_STOPS, last);
    low = Math.max(Math.min(low, high - MIN_APERTURE_STOPS), 0);
  }
  return [APERTURE_TICKS[low], APERTURE_TICKS[high]];
}

/** 0…1 along a logarithmic axis. */
export function logPosition(value, [start, end]) {
  if (!(value > 0) || !(start > 0) || !(end > start)) return 0;
  return (Math.log(value) - Math.log(start)) / (Math.log(end) - Math.log(start));
}

/**
 * Every rear lens of every phone, placed by its 35 mm equivalent focal length (x) and aperture (y).
 * phones: [{ key, name, cameras }]; isSelected(camera) marks the emphasised lenses.
 * A zoom lens is a segment across its focal range, a variable aperture a vertical segment.
 */
export function buildApertureChart(phones, isSelected = () => false) {
  const series = phones.map((phone, index) => ({
    index,
    key: phone.key,
    name: phone.name,
    lenses: (phone.cameras || []).filter((camera) => camera.facing === "back").flatMap((camera) => {
      const focal = equivalentFocalSpan(camera);
      const aperture = equivalentApertureSpan(camera);
      if (!focal || !aperture) return [];

      return [{
        seriesIndex: index,
        phoneName: phone.name,
        camera,
        x1: focal.short,
        y1: aperture.wide,
        x2: focal.long ?? focal.short,
        y2: aperture.narrow ?? aperture.wide,
        shape: focal.long ? "zoom" : aperture.narrow ? "aperture" : "point",
        selected: Boolean(isSelected(camera, phone)),
      }];
    }),
  }));

  const lenses = series.flatMap((item) => item.lenses);
  const xDomain = focalDomain(lenses.flatMap((lens) => [lens.x1, lens.x2]));
  const yDomain = apertureDomain(lenses.flatMap((lens) => [lens.y1, lens.y2]));

  return {
    series,
    lenses,
    xDomain,
    yDomain,
    xTicks: FOCAL_TICKS.filter((tick) => tick >= xDomain[0] && tick <= xDomain[1]),
    yTicks: APERTURE_TICKS.filter((tick) => tick >= yDomain[0] && tick <= yDomain[1]),
  };
}

// ---------------------------------------------------------------------------------------------
// Sensor size

// The one source of the sensor's size: the spec captions (camera.js) and the charts use these, so a
// caption never gives a size the chart doesn't draw, or the other way round.

/** The active area in mm as given by the spec sheet, long side first; null without both sides. */
export function exactSensorSize(camera) {
  if (!positive(camera?.sensorWidthMm) || !positive(camera?.sensorHeightMm)) return null;
  return {
    width: Math.max(camera.sensorWidthMm, camera.sensorHeightMm),
    height: Math.min(camera.sensorWidthMm, camera.sensorHeightMm),
  };
}

/**
 * Long side / short side of the sensor: its exact size, else the raw photo's pixels, else the stored
 * "4:3"; null when unknown.
 */
export function rawAspectRatio(camera) {
  const exact = exactSensorSize(camera);
  if (exact) return exact.width / exact.height;
  if (positive(camera?.photoWidthPx) && positive(camera?.photoHeightPx)) {
    return Math.max(camera.photoWidthPx, camera.photoHeightPx) / Math.min(camera.photoWidthPx, camera.photoHeightPx);
  }
  const sides = (camera?.aspectRatio || "").split(":").map(Number);
  if (sides.length !== 2 || !sides.every(positive)) return null;
  return Math.max(...sides) / Math.min(...sides);
}

/**
 * The photo's pixels, long side first, when they are the sensor's (within 5 % of its megapixels);
 * a smaller photo is a binned output with bigger pixels. Null otherwise.
 */
export function photoSensorPixels(camera) {
  const mp = camera?.resolutionMp;
  if (!positive(camera?.photoWidthPx) || !positive(camera?.photoHeightPx) || !positive(mp)) return null;
  const photoMp = (camera.photoWidthPx * camera.photoHeightPx) / 1e6;
  if (Math.abs(photoMp - mp) / mp > PHOTO_MP_TOLERANCE) return null;
  return {
    width: Math.max(camera.photoWidthPx, camera.photoHeightPx),
    height: Math.min(camera.photoWidthPx, camera.photoHeightPx),
  };
}

// The sensor's pixels, else the megapixels at the raw aspect ratio; null when the ratio isn't known.
function sensorPixels(camera) {
  const photo = photoSensorPixels(camera);
  if (photo) return [photo.width, photo.height];
  const ratio = rawAspectRatio(camera);
  if (!ratio) return null;
  const width = Math.sqrt(camera.resolutionMp * 1e6 * ratio);
  return [width, width / ratio];
}

/** The exact size, else pixels × pixel pitch, else the crop factor; null when none is known. */
export function sensorDiagonalMm(camera) {
  if (!camera) return null;
  const exact = exactSensorSize(camera);
  if (exact) return Math.hypot(exact.width, exact.height);
  if (positive(camera.pixelPitchUm) && positive(camera.resolutionMp)) {
    const pixels = sensorPixels(camera);
    if (pixels) {
      const diagonal = Math.hypot(pixels[0], pixels[1]) * camera.pixelPitchUm / 1000;
      if (positive(diagonal)) return diagonal;
    }
  }
  return positive(camera.cropFactor) ? FULL_FRAME_DIAGONAL_MM / camera.cropFactor : null;
}

/**
 * "1/1.28", "1/1.3 inch", "Type 1/1.3", "1-inch", "1.0-type", "4/3", "Four Thirds" -> the
 * denominator of 1/x" (smaller = larger sensor). "4/3" is the 4/3"-type (1/0.75), which is also
 * what Four Thirds sensors are named after.
 */
export function parseSensorFormat(format) {
  const text = String(format ?? "")
    .toLowerCase()
    .replace(/,/g, ".")
    .replace(/["″”'′]/g, " ")
    .replace(/(?<![a-z])(?:type|inch(?:es)?|in)(?![a-z])\.?/g, " ")
    .replace(/(\d)\s*-\s*(?=\s|$)/g, "$1") // "1-inch" -> "1"
    .trim();
  if (!text) return null;
  if (/^(?:micro\s+)?four[\s-]*thirds$/.test(text)) return 0.75;

  if (text.includes("/")) {
    const parts = text.split("/").map((part) => (/^\d*\.?\d+$/.test(part.trim()) ? Number(part.trim()) : NaN));
    if (parts.length !== 2 || !parts.every(positive)) return null;
    return parts[1] / parts[0];
  }
  const inches = /^\d*\.?\d+$/.test(text) ? Number(text) : NaN;
  return positive(inches) ? 1 / inches : null;
}

function knownDenominator(camera) {
  if (camera.sensorFormat?.trim()) return positive(camera.sensorDenominator) ? camera.sensorDenominator : parseSensorFormat(camera.sensorFormat);
  if (camera.sensorFormatApprox?.trim()) {
    return positive(camera.sensorDenominatorApprox) ? camera.sensorDenominatorApprox : parseSensorFormat(camera.sensorFormatApprox);
  }
  return null;
}

// The 1/x" naming is the old vidicon tube convention, not 25.4 mm: 16 mm of diagonal per "inch"
// from 1/2" up, 18 mm below an 8 mm diagonal (the 16 mm rule alone names a 7.06 mm sensor 1/2.27"
// instead of 1/2.55").
export function formatDenominatorOf(diagonalMm) {
  return positive(diagonalMm) ? (diagonalMm < 8 ? 18 : 16) / diagonalMm : null;
}

// The inverse, kept monotonic across the step so a smaller format never draws larger.
function formatDiagonalMm(denominator) {
  if (!positive(denominator)) return null;
  if (denominator <= 2) return 16 / denominator;
  if (denominator >= 2.25) return 18 / denominator;
  return 8;
}

/**
 * { width, height } of the sensor in mm, long side first: the exact size when given. Otherwise the
 * diagonal from the pixel pitch, else
 * the crop factor, else the stored format; split by the raw aspect ratio, 4:3 (the usual phone
 * sensor) when that isn't known. Null when no diagonal can be worked out.
 */
export function sensorDimensionsMm(camera) {
  if (!camera) return null;
  const exact = exactSensorSize(camera);
  if (exact) return exact;
  const diagonal = sensorDiagonalMm(camera) ?? formatDiagonalMm(knownDenominator(camera));
  if (!positive(diagonal)) return null;
  const ratio = rawAspectRatio(camera) ?? DEFAULT_ASPECT_RATIO;
  const height = diagonal / Math.sqrt(ratio * ratio + 1);
  return { width: height * ratio, height };
}

/** Drawn whenever the size can be worked out: the same cases in which its caption gives one. */
export function hasKnownSensorSize(camera) {
  return sensorDimensionsMm(camera) !== null;
}

// ---------------------------------------------------------------------------------------------
// Same framing: every lens compared as if it took the same picture as the longest one

/** A crop is applied from this factor on. */
export const MINIMUM_CROP = 1.05;

/** The equivalent focal range in whole millimetres, as displayed. */
export function framingRange(camera) {
  const span = equivalentFocalSpan(camera);
  if (!span) return null;
  const short = Math.round(span.short);
  if (short <= 0) return null;
  return { short, long: Math.max(Math.round(span.long ?? span.short), short) };
}

export function framingTarget(ranges) {
  const longs = ranges.filter(Boolean).map((range) => range.long);
  return longs.length ? Math.max(...longs) : null;
}

/** { kind: "unknown" | "full" | "crop", factor } */
export function framingOf(range, target) {
  if (!range || !target) return { kind: "unknown", factor: 1 };
  if (target >= range.short && target <= range.long) return { kind: "full", factor: 1 };
  const factor = target / range.long;
  return factor >= MINIMUM_CROP ? { kind: "crop", factor } : { kind: "full", factor: 1 };
}

/**
 * The boxes of the to-scale sensor diagram. inputs: [{ key, label, camera, seriesIndex, selected }].
 * With sameFraming each box also says which part of the sensor the lens uses (used*), the target
 * being the longest focal length of framingCameras. Largest (used) area first, so smaller boxes
 * stay visible on top.
 */
export function buildSensorScale(inputs, { reference = true, sameFraming = false, framingCameras } = {}) {
  const measured = inputs.flatMap((input) => {
    const size = sensorDimensionsMm(input.camera);
    return size ? [{ ...input, ...size }] : [];
  });
  if (measured.length === 0) return { boxes: [], reference: null };

  const target = sameFraming
    ? framingTarget((framingCameras ?? inputs.map((input) => input.camera)).map((camera) => (camera ? framingRange(camera) : null)))
    : null;

  const boxes = measured
    .map((box) => {
      const framing = sameFraming ? framingOf(framingRange(box.camera), target) : { kind: "full", factor: 1 };
      return { ...box, framing, usedWidth: box.width / framing.factor, usedHeight: box.height / framing.factor };
    })
    .sort((a, b) => b.usedWidth * b.usedHeight - a.usedWidth * a.usedHeight);

  return { boxes, reference: reference ? { ...ONE_INCH_SENSOR } : null };
}

// ---------------------------------------------------------------------------------------------
// Field of view

/**
 * Nested 4:3 frames by 35 mm equivalent focal length, relative to the widest lens (widest first).
 * inputs: [{ key, label, camera, selected }]. A zoom lens has an inner frame for its long end.
 */
export function buildFovFrames(inputs) {
  const valid = inputs.flatMap((input) => {
    const span = equivalentFocalSpan(input.camera);
    return span ? [{ ...input, focal: span.short, focalMax: span.long }] : [];
  });
  if (valid.length === 0) return [];

  const widest = Math.min(...valid.map((frame) => frame.focal));
  const clamp = (value, min) => Math.min(1, Math.max(min, value));

  return valid
    .sort((a, b) => a.focal - b.focal)
    .map((frame) => ({
      ...frame,
      scale: clamp(widest / frame.focal, 0.05),
      innerScale: frame.focalMax ? clamp(widest / frame.focalMax, 0.04) : null,
    }));
}
