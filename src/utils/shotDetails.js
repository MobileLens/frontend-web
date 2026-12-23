// The settings a sample photo was taken with, as the Android photo viewer shows them
// (phones/model/ShotDetails.kt, phones/ui/LensLabels.kt). No imports, so `node --test` runs it.

// The focal length camera apps call 1× sits about here, so of several wide lenses facing one way
// the one closest to it is taken for 1×.
const TYPICAL_MAIN_FOCAL_LENGTH_35MM = 24;

function upTo(value, digits) {
  return String(Number(value.toFixed(digits)));
}

// Exposure time as cameras show it: fractions down to 1/3 s ("1/120 s", "1/3 s"), seconds above
// ("0.4 s", "0.7 s", "2 s"). Null when unknown.
export function formatShutterSpeed(seconds) {
  if (!(seconds > 0)) return null;
  return 1 / seconds >= 2.95 ? `1/${Math.round(1 / seconds)} s` : `${upTo(seconds, 1)} s`;
}

// "2× digital" from 1.05×; below that (or unknown) nothing worth showing.
export function formatDigitalZoom(zoom) {
  return zoom >= 1.05 ? `${upTo(zoom, 1)}× digital` : null;
}

/**
 * Each camera of a phone by ID: { cropFactor, mainFocal35 }, where mainFocal35 is the 35 mm
 * equivalent of 1×: the wide camera facing the same way (nearest 24 mm when there are several),
 * else the only camera facing that way.
 */
export function shotCameras(cameras) {
  const known = (cameras || []).filter((camera) => camera.focalLengthMm > 0 && camera.cropFactor > 0);
  const focal35 = (camera) => camera.focalLengthMm * camera.cropFactor;
  const mains = {};

  for (const facing of ["back", "front"]) {
    const facingCameras = (cameras || []).filter((camera) => camera.facing === facing);
    const wides = known.filter((camera) => camera.facing === facing && camera.type === "wide");
    const main = wides.length
      ? wides.reduce((best, camera) =>
        Math.abs(focal35(camera) - TYPICAL_MAIN_FOCAL_LENGTH_35MM) < Math.abs(focal35(best) - TYPICAL_MAIN_FOCAL_LENGTH_35MM) ? camera : best)
      : facingCameras.length === 1 && known.includes(facingCameras[0]) ? facingCameras[0] : null;
    if (main) mains[facing] = focal35(main);
  }

  // Cameras with an unknown crop factor too: a photo's own 35 mm equivalent is enough for its zoom.
  return new Map((cameras || []).map((camera) => [
    camera.id,
    { cropFactor: camera.cropFactor ?? null, mainFocal35: mains[camera.facing] ?? null },
  ]));
}

/**
 * { aperture, shutter, iso, focalLength, equivalent, zoom, digitalZoom } as display strings, each
 * null when unknown; null altogether when nothing is known. The aperture and focal length are the
 * lens's real ones; the 35 mm equivalent and the zoom from the main camera count the digital zoom.
 * The equivalent is the photo's own (exifFocalLength35mm, never multiplied again), else worked out when
 * the focal length, crop factor and digital zoom are all known (API guide, section 21).
 */
export function shotDetails(photo, camera) {
  const positive = (value) => (value > 0 ? value : null);
  const aperture = positive(photo.exifAperture);
  const shutter = positive(photo.exifShutterSpeed);
  const iso = positive(photo.exifIso);
  const focal = positive(photo.exifFocalLength);
  const digitalZoom = photo.exifDigitalZoom >= 1 ? photo.exifDigitalZoom : null;

  const equivalent = positive(photo.exifFocalLength35mm) ??
    (focal && digitalZoom && camera?.cropFactor > 0 ? focal * camera.cropFactor * digitalZoom : null);
  const zoom = equivalent && camera?.mainFocal35 > 0 ? equivalent / camera.mainFocal35 : null;

  if (!aperture && !shutter && !iso && !focal && !equivalent) return null;

  return {
    aperture: aperture && `f/${upTo(aperture, 2)}`,
    shutter: formatShutterSpeed(shutter),
    iso: iso && String(iso),
    focalLength: focal && `${upTo(focal, 2)} mm`,
    equivalent: equivalent && `${Math.round(equivalent)} mm`,
    zoom: zoom && `${upTo(zoom, 1)}×`,
    digitalZoom: formatDigitalZoom(digitalZoom),
  };
}
