import assert from "node:assert/strict";
import { test } from "node:test";
import { cameraToForm, formToCamera, formatCropFactor, toNumber } from "./cameraSpec.js";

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

test("crop factor, pixel pitch and sensor MP may be unknown", () => {
  const unknown = { ...XIAOMI_12, cropFactor: null, cropFactorSource: "unknown", pixelPitchUm: null, resolutionMp: null, photoResolutionsMp: [] };
  const { spec, error } = formToCamera(cameraToForm(unknown));
  assert.equal(error, undefined);
  assert.deepEqual([spec.cropFactor, spec.pixelPitchUm, spec.resolutionMp], [null, null, null]);
});

test("a calculated or estimated crop factor is never sent as a reported one", () => {
  assert.equal(cameraToForm(RICH).cropFactor, "3.6");
  assert.equal(cameraToForm({ ...RICH, cropFactorReported: null, cropFactorSource: "estimated" }).cropFactor, "");
  assert.equal(cameraToForm({ ...XIAOMI_12, cropFactorReported: null, cropFactorSource: "legacy" }).cropFactor, "6.1");
  assert.equal(formatCropFactor(RICH), "3.54 (calculated)");
  assert.equal(formatCropFactor(XIAOMI_12), "6.1");
  assert.equal(formatCropFactor({ cropFactor: null }), null);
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
