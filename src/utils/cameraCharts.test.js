import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  apertureDomain,
  buildApertureChart,
  buildFovFrames,
  buildSensorScale,
  focalDomain,
  framingOf,
  framingRange,
  hasKnownSensorSize,
  logPosition,
  parseSensorFormat,
  sensorDimensionsMm,
} from "./cameraCharts.js";
import { formatSensorModel, parseSensorModel } from "./sensorModel.js";

const wide = { id: "w", facing: "back", type: "wide", focalLengthMm: 6.9, cropFactor: 3.6, aperture: 1.7, sensorFormat: "1/1.3" };
const tele = { id: "t", facing: "back", type: "tele", focalLengthMm: 15, cropFactor: 5, aperture: 2.8, sensorFormatApprox: "1/2.5" };
const front = { id: "f", facing: "front", type: "wide", focalLengthMm: 3, cropFactor: 8, aperture: 2.2 };

describe("focal length × aperture chart", () => {
  test("focal axis: 12.5 mm at the bottom, fitted at the top but never under 50 mm", () => {
    assert.deepEqual(focalDomain([]), [12.5, 300]);
    assert.deepEqual(focalDomain([24, 30]), [12.5, 50]);
    assert.equal(focalDomain([10, 120])[0], 10 / 1.15);
    assert.equal(Math.round(focalDomain([24, 120])[1]), 138);
    assert.equal(focalDomain([24, 280])[1], 300);
    assert.equal(Math.round(focalDomain([24, 400])[1]), 460);
  });

  test("aperture axis: full stops around the lenses, at least two stops tall", () => {
    assert.deepEqual(apertureDomain([]), [2.8, 16]);
    assert.deepEqual(apertureDomain([6.1, 9.8]), [5.6, 11]);
    assert.deepEqual(apertureDomain([8, 8]), [8, 16]);
    assert.deepEqual(apertureDomain([200, 250]), [128, 256]);
  });

  test("log position", () => {
    assert.ok(Math.abs(logPosition(25, [12.5, 50]) - 0.5) < 1e-9);
    assert.equal(logPosition(0, [12.5, 50]), 0);
  });

  test("rear lenses only, zoom and variable aperture as segments", () => {
    const zoom = { ...tele, id: "z", opticalZoom: true, focalLengthMaxMm: 30, variableAperture: true, apertureNarrow: 4 };
    const variable = { ...wide, id: "v", variableAperture: true, apertureNarrow: 4 };
    const chart = buildApertureChart(
      [{ key: "a", name: "A", cameras: [wide, front, zoom] }, { key: "b", name: "B", cameras: [variable] }],
      (camera) => camera.id === "w",
    );

    assert.equal(chart.lenses.length, 3);
    const [w, z] = chart.series[0].lenses;
    assert.equal(w.shape, "point");
    assert.equal(w.selected, true);
    assert.equal(z.shape, "zoom");
    assert.deepEqual([z.x1, z.x2, z.y1, z.y2], [75, 150, 14, 20]);
    assert.equal(chart.series[1].lenses[0].shape, "aperture");
    assert.deepEqual(chart.xTicks, [12.5, 25, 50, 100]);
  });
});

describe("sensor size and same framing", () => {
  test("format strings", () => {
    assert.equal(parseSensorFormat('1/1.28"'), 1.28);
    assert.equal(parseSensorFormat("1"), 1);
    assert.equal(parseSensorFormat("4/3"), 0.75);
    assert.equal(parseSensorFormat(""), null);
  });

  test("format strings: the usual spellings", () => {
    for (const text of ["1/1.3 inch", "Type 1/1.3", "1/1.3-type", "1/1.3in", "1/1,3″", "1/1.3''"]) {
      assert.equal(parseSensorFormat(text), 1.3, text);
    }
    assert.equal(parseSensorFormat("1-inch"), 1);
    assert.equal(parseSensorFormat("1.0-type"), 1);
    assert.equal(parseSensorFormat("Four Thirds"), 0.75);
    assert.equal(parseSensorFormat("Micro Four Thirds"), parseSensorFormat("4/3"));
    assert.equal(parseSensorFormat("IMX989"), null);
    assert.equal(parseSensorFormat("1/x"), null);
  });

  test("the size is drawn exactly when it can be worked out", () => {
    assert.equal(hasKnownSensorSize({ cropFactor: 4.5 }), true);
    assert.equal(hasKnownSensorSize({ sensorFormat: "1/1.3 inch" }), true);
    assert.equal(hasKnownSensorSize({ sensorFormat: "unknown" }), false);
    assert.equal(hasKnownSensorSize(null), false);
  });

  test("dimensions from pixel pitch, crop factor, else the stored format", () => {
    const pitch = { pixelPitchUm: 1, resolutionMp: 48, photoWidthPx: 8000, photoHeightPx: 6000 };
    const size = sensorDimensionsMm(pitch);
    assert.equal(Math.round(size.width * 100) / 100, 8);
    assert.equal(Math.round(size.height * 100) / 100, 6);

    const crop = sensorDimensionsMm({ cropFactor: 43.27 / 10 });
    assert.equal(Math.round(Math.hypot(crop.width, crop.height) * 1000) / 1000, 10);

    const stored = sensorDimensionsMm({ sensorFormat: "1", sensorDenominator: 1 });
    assert.equal(Math.round(Math.hypot(stored.width, stored.height)), 16);
  });

  test("framing: whole millimetres, zoom range contains the target, crop from 1.05", () => {
    assert.deepEqual(framingRange(wide), { short: 25, long: 25 });
    assert.deepEqual(framingOf({ short: 25, long: 25 }, 75), { kind: "crop", factor: 3 });
    assert.equal(framingOf({ short: 70, long: 200 }, 75).kind, "full");
    assert.equal(framingOf({ short: 24, long: 24 }, 25).kind, "full");
    assert.equal(framingOf(null, 75).kind, "unknown");
  });

  test("boxes: the used part of a wider lens shrinks, largest used area first", () => {
    const inputs = [{ key: "w", camera: wide }, { key: "t", camera: tele }];
    const whole = buildSensorScale(inputs);
    assert.deepEqual(whole.boxes.map((box) => box.key), ["w", "t"]);
    assert.ok(whole.reference);

    const framed = buildSensorScale(inputs, { reference: false, sameFraming: true });
    const w = framed.boxes.find((box) => box.key === "w");
    assert.equal(w.framing.kind, "crop");
    assert.equal(w.framing.factor, 3);
    assert.equal(w.usedWidth, w.width / 3);
    assert.equal(framed.boxes[0].key, "t");
    assert.equal(framed.reference, null);
  });
});

test("field of view frames relative to the widest lens", () => {
  const frames = buildFovFrames([{ key: "t", camera: tele }, { key: "w", camera: wide }]);
  assert.deepEqual(frames.map((frame) => frame.key), ["w", "t"]);
  assert.equal(frames[0].scale, 1);
  assert.equal(Math.round(frames[1].scale * 1000) / 1000, Math.round((24.84 / 75) * 1000) / 1000);
});

test("sensor maker next to the model", () => {
  assert.equal(formatSensorModel("IMX890"), "Sony IMX890");
  assert.equal(formatSensorModel("Sony IMX989"), "Sony IMX989");
  assert.equal(formatSensorModel("SonyIMX766"), "Sony IMX766");
  assert.equal(formatSensorModel("IMX989 (Sony)"), "Sony IMX989");
  assert.equal(formatSensorModel("ISOCELL HP2"), "Samsung ISOCELL HP2");
  assert.equal(formatSensorModel("S5KGN3"), "Samsung S5KGN3");
  assert.equal(formatSensorModel("OV64B"), "OmniVision OV64B");
  assert.equal(formatSensorModel("LYT-900"), "Sony LYT-900");
  assert.equal(formatSensorModel("Custom 50MP"), "Custom 50MP");
  assert.deepEqual(parseSensorModel("Sony"), { brand: null, model: "Sony" });
  assert.equal(formatSensorModel("  "), null);
});
