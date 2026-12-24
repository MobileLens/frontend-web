import assert from "node:assert/strict";
import { test } from "node:test";
import { cameraToForm, equivalentInUse, equivalentSource, formToCamera, formatCropFactor, isEquivalentApproximate, toNumber } from "./cameraSpec.js";

const XIAOMI_12 = {
  type: "wide", facing: "back", focalLengthMm: 5.6, aperture: 1.88, cropFactor: 6.1, pixelPitchUm: 1,
  resolutionMp: 50.4, activeResolutionMp: 12.6, photoResolutionsMp: [12.6], videoModes: [],
};

test("the form keeps the saved list and sends it back, never activeResolutionMp", () => {
  const { spec } = formToCamera(cameraToForm(XIAOMI_12));
  assert.deepEqual(spec.photoResolutionsMp, [12.6]);
  assert.equal("activeResolutionMp" in spec, false);
});

test("a fixed list is sent normalised", () => {
  const form = { ...cameraToForm(XIAOMI_12), photoResolutionsMp: [12.6, 50.4, 50] };
  assert.deepEqual(formToCamera(form).spec.photoResolutionsMp, [50.4, 12.6]);
});

test("cleared sizes are sent as [] (unknown)", () => {
  const form = { ...cameraToForm(XIAOMI_12), photoResolutionsMp: [] };
  assert.deepEqual(formToCamera(form).spec.photoResolutionsMp, []);
});

test("a size above a lowered sensor resolution stops the save", () => {
  const form = { ...cameraToForm(XIAOMI_12), resolutionMp: "12", photoResolutionsMp: [50.4, 12.6] };
  assert.match(formToCamera(form).error, /^Photo sizes: .*larger than the sensor/);
});

test("a camera without the field starts as unknown", () => {
  const legacy = { ...XIAOMI_12, photoResolutionsMp: undefined };
  assert.deepEqual(cameraToForm(legacy).photoResolutionsMp, []);
});

test("numbers as typed: comma decimals, thousands separators, nothing else", () => {
  assert.equal(toNumber(""), null);
  assert.equal(toNumber("  "), null);
  assert.equal(toNumber("1.8"), 1.8);
  assert.equal(toNumber("1,8"), 1.8);
  assert.equal(toNumber(".5"), 0.5);
  assert.equal(toNumber(5.6), 5.6);
  assert.equal(toNumber("4000"), 4000);
  assert.equal(toNumber("4,000"), 4000);
  assert.equal(toNumber("12,000,000"), 12000000);
  for (const text of ["1,2,3", "1e3", "0x10", "12 mm", "1.2.3", "abc"]) {
    assert.ok(Number.isNaN(toNumber(text)), text);
  }
});

// As the API answers since the camera model of December 2026.
const RICH = {
  ...XIAOMI_12, resolutionMp: 50, cropFactor: 3.54058, cropFactorReported: 3.6, cropFactorSource: "calculated",
  sensorWidthMm: 9.8, sensorHeightMm: 7.3, photoResolutionsMp: [50.3316, 12.1928],
  photoModes: [
    { widthPx: 8192, heightPx: 6144, resolutionMp: 50.3316, binningFactor: 1, isDefault: false },
    { widthPx: 4032, heightPx: 3024, resolutionMp: 12.1928, binningFactor: 2, isDefault: true },
  ],
  videoModes: [{ id: "v", cameraId: "c", widthPx: 3840, heightPx: 2160, fpsMax: 60, note: null }],
};

test("an untouched form changes nothing", () => {
  for (const camera of [XIAOMI_12, RICH, { ...RICH, variableAperture: true, apertureNarrow: 4, opticalZoom: true, focalLengthMaxMm: 9 }]) {
    assert.deepEqual(formToCamera(cameraToForm(camera), camera), { spec: {} });
  }
});

test("only the edited fields are sent, null for a cleared one", () => {
  const form = { ...cameraToForm(RICH), aperture: "1,9", pixelPitchUm: "", note: " New " };
  assert.deepEqual(formToCamera(form, RICH).spec, { aperture: 1.9, pixelPitchUm: null, note: "New" });
});

test("the equivalent, pixel pitch and sensor MP may be unknown", () => {
  const unknown = { ...XIAOMI_12, cropFactor: null, cropFactorSource: "unknown", pixelPitchUm: null, resolutionMp: null, photoResolutionsMp: [] };
  const { spec, error } = formToCamera(cameraToForm(unknown));
  assert.equal(error, undefined);
  assert.deepEqual([spec.equivalentFocalLengthMm, spec.pixelPitchUm, spec.resolutionMp], [null, null, null]);
});

test("the effective crop factor is shown with its source", () => {
  assert.equal(formatCropFactor(RICH), "3.54 (calculated)");
  assert.equal(formatCropFactor(XIAOMI_12), "6.1");
  assert.equal(formatCropFactor({ cropFactor: null }), null);
});

// 35 mm equivalents as the API answers: the effective value, whoever or whatever it comes from.
const ESTIMATED = {
  ...RICH, cropFactor: 4.2359, cropFactorReported: null, cropFactorSource: "estimated",
  equivalentFocalLengthMm: 23.721, equivalentFocalLengthSource: "sensor_dimensions", equivalenceIsApproximate: true,
};
const SUPPLIED = {
  ...ESTIMATED, cropFactor: 24 / 5.6, cropFactorSource: "reported",
  equivalentFocalLengthMm: 24, equivalentFocalLengthSource: "exif", equivalenceIsApproximate: false,
};

test("the crop factor is never sent: the backend ignores it", () => {
  assert.equal("cropFactor" in formToCamera(cameraToForm(XIAOMI_12)).spec, false);
  assert.equal("cropFactor" in cameraToForm(RICH), false);
});

test("only a supplied equivalent fills the form, never one worked out", () => {
  assert.equal(cameraToForm(SUPPLIED).equivalentFocalLengthMm, "24");
  for (const source of ["sensor_dimensions", "sensor_estimate", "unknown", undefined]) {
    assert.equal(cameraToForm({ ...ESTIMATED, equivalentFocalLengthSource: source }).equivalentFocalLengthMm, "", source);
  }
  for (const camera of [ESTIMATED, SUPPLIED]) assert.deepEqual(formToCamera(cameraToForm(camera), camera), { spec: {} });
});

test("an entered equivalent is sent alone, so the backend records the moderator as its source", () => {
  const entered = (camera, text) => formToCamera({ ...cameraToForm(camera), equivalentFocalLengthMm: text }, camera);
  assert.deepEqual(entered(ESTIMATED, "24"), { spec: { equivalentFocalLengthMm: 24 } });
  assert.deepEqual(entered(ESTIMATED, "23.721"), { spec: { equivalentFocalLengthMm: 23.721 } }); // the estimate, now confirmed
  assert.deepEqual(entered(SUPPLIED, "23"), { spec: { equivalentFocalLengthMm: 23 } });
  assert.deepEqual(entered(SUPPLIED, ""), { spec: { equivalentFocalLengthMm: null } }); // back to the estimate
  assert.match(entered(ESTIMATED, "24 mm").error, /must be a number/);
});

test("the source of the equivalent in words", () => {
  assert.equal(equivalentSource(SUPPLIED), "photo EXIF");
  assert.equal(equivalentSource({ equivalentFocalLengthSource: "manufacturer" }), "manufacturer");
  assert.equal(equivalentSource({ equivalentFocalLengthSource: "moderator" }), "moderator");
  assert.equal(equivalentSource(ESTIMATED), "worked out from sensor size");
  assert.equal(equivalentSource({ equivalentFocalLengthSource: "sensor_estimate" }), "estimated from pixel pitch");
  assert.equal(equivalentSource({ equivalentFocalLengthSource: "unknown" }), null);
  assert.equal(equivalentSource(XIAOMI_12), null);
});

test("the equivalent in use, with its source", () => {
  assert.equal(equivalentInUse(ESTIMATED), "≈24 mm, worked out from sensor size");
  assert.equal(equivalentInUse(SUPPLIED), "24 mm, photo EXIF");
  assert.equal(equivalentInUse(XIAOMI_12), "34 mm"); // an older backend gives no source
  assert.equal(equivalentInUse({ focalLengthMm: 5.6, cropFactor: null }), null);
  assert.equal(equivalentInUse(undefined), null); // a new camera
});

test("an approximate equivalent needs a decision; a supplied or unknown one doesn't", () => {
  assert.equal(isEquivalentApproximate(ESTIMATED), true);
  assert.equal(isEquivalentApproximate(SUPPLIED), false);
  assert.equal(isEquivalentApproximate({ cropFactorSource: "estimated" }), true); // without the newer field
  assert.equal(isEquivalentApproximate({ cropFactor: null, cropFactorSource: "unknown", equivalenceIsApproximate: false }), false);
});

test("editing the sizes keeps the details of the remaining photo modes", () => {
  const form = { ...cameraToForm(RICH), photoResolutionsMp: [24, 12.2] };
  assert.deepEqual(formToCamera(form, RICH).spec, { photoModes: [RICH.photoModes[1], { resolutionMp: 24 }] });
  const plain = { ...RICH, photoModes: RICH.photoResolutionsMp.map((resolutionMp) => ({ resolutionMp, widthPx: null, heightPx: null, binningFactor: null, isDefault: false })) };
  assert.deepEqual(formToCamera(form, plain).spec, { photoResolutionsMp: [24, 12.2] });
});

test("sensor dimensions: both or neither", () => {
  assert.match(formToCamera({ ...cameraToForm(RICH), sensorHeightMm: "" }, RICH).error, /both the sensor width and height/);
  assert.deepEqual(formToCamera({ ...cameraToForm(RICH), sensorWidthMm: "", sensorHeightMm: "" }, RICH).spec, { sensorWidthMm: null, sensorHeightMm: null });
});
