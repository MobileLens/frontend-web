import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { cameraSlots, comparisonSlots, formatAspectRatio, formatSensorDimensions, formatSensorSize, sortCameras, videoSummary } from "./camera.js";
import { hasKnownSensorSize, sensorDimensionsMm } from "./cameraCharts.js";

describe("videoSummary", () => {
  test("a small 4:3 mode is not open gate", () => {
    const lines = videoSummary([
      { widthPx: 3840, heightPx: 2160, fpsMax: 60 },
      { widthPx: 640, heightPx: 480, fpsMax: 30 },
      { widthPx: 1440, heightPx: 1080, fpsMax: 30 },
    ]);
    assert.deepEqual(lines.map((line) => line.text), ["4K up to 60 fps"]);
  });

  test("a large 4:3 mode is open gate; an unknown frame rate is left out", () => {
    const lines = videoSummary([
      { widthPx: 3840, heightPx: 2160, fpsMax: 60 },
      { widthPx: 3840, heightPx: 2880, fpsMax: null },
    ]);
    assert.deepEqual(lines.map((line) => line.text), ["4K up to 60 fps", "Open gate 3840×2880"]);
    assert.equal(videoSummary([{ widthPx: 4032, heightPx: 3024, fpsMax: 30 }])[0].text, "Open gate 4032×3024 up to 30 fps");
  });

  test("a mode noted as open gate counts whatever its shape", () => {
    const lines = videoSummary([{ widthPx: 3840, heightPx: 2160, fpsMax: 30, note: "Open gate" }]);
    assert.deepEqual(lines, [{ text: "Open gate 3840×2160 up to 30 fps", note: null }]);
  });
});

describe("comparisonSlots", () => {
  const lens = (id, type, focalLengthMm) => ({ id, facing: "back", type, focalLengthMm, cropFactor: 1 });
  const ids = (slots) => Object.fromEntries(Object.entries(slots).map(([slot, camera]) => [slot, camera.id]));

  test("a lone telephoto sits in the row of the nearest focal length", () => {
    const a = [lens("aw", "wide", 24), lens("a3", "tele", 72), lens("a5", "tele", 120)];
    const b = [lens("bw", "wide", 23), lens("b5", "tele", 115)];
    const [slotsA, slotsB] = comparisonSlots([a, b]);
    assert.deepEqual(ids(slotsA), { "back-wide": "aw", "back-tele": "a3", "back-tele-2": "a5" });
    assert.deepEqual(ids(slotsB), { "back-wide": "bw", "back-tele-2": "b5" });

    const [, slotsC] = comparisonSlots([a, [lens("c3", "tele", 70)]]);
    assert.deepEqual(ids(slotsC), { "back-tele": "c3" });
  });

  test("the same number of lenses keeps the order of cameraSlots", () => {
    const a = [lens("a3", "tele", 72), lens("a5", "tele", 120)];
    const b = [lens("b3", "tele", 50), lens("b10", "tele", 240)];
    assert.deepEqual(comparisonSlots([a, b]), [cameraSlots(a), cameraSlots(b)]);
  });
});

describe("sensor size: caption and chart agree", () => {
  test("a crop factor without an aspect ratio gives both a size", () => {
    const camera = { pixelPitchUm: 1, resolutionMp: 50, cropFactor: 4.5 };
    const size = sensorDimensionsMm(camera);
    assert.equal(formatSensorDimensions(camera), `≈${size.width.toFixed(2)} × ${size.height.toFixed(2)} mm`);
    assert.equal(formatSensorDimensions(camera), "≈7.69 × 5.77 mm");
    assert.match(formatSensorSize(camera), /^≈1\//);
    assert.equal(hasKnownSensorSize(camera), true);
  });

  test("pixels × pitch", () => {
    const camera = { pixelPitchUm: 1, resolutionMp: 48, photoWidthPx: 8000, photoHeightPx: 6000 };
    assert.equal(formatSensorDimensions(camera), "≈8.00 × 6.00 mm");
    assert.equal(formatSensorSize(camera), '≈1/1.6"');
  });

  test("the exact size wins over everything worked out, also over the photo's shape", () => {
    const camera = { sensorWidthMm: 9.8, sensorHeightMm: 7.3, cropFactor: 3.54, pixelPitchUm: 1, resolutionMp: 50, photoWidthPx: 4000, photoHeightPx: 2250 };
    assert.deepEqual(sensorDimensionsMm(camera), { width: 9.8, height: 7.3 });
    assert.equal(formatSensorDimensions(camera), "9.8 × 7.3 mm");
    assert.equal(formatAspectRatio(camera), "4:3");
    assert.equal(hasKnownSensorSize({ sensorWidthMm: 9.8, sensorHeightMm: 7.3, cropFactor: null }), true);
  });

  test("a lens with an unknown equivalent focal length comes last", () => {
    const lens = (type, cropFactor) => ({ facing: "back", type, focalLengthMm: 6, cropFactor });
    assert.deepEqual(sortCameras([lens("tele", null), lens("wide", 4), lens("ultrawide", 2)]).map((c) => c.type), ["ultrawide", "wide", "tele"]);
  });

  test("nothing known: no caption and no chart", () => {
    assert.equal(formatSensorDimensions({}), null);
    assert.equal(formatSensorSize({}), "—");
    assert.equal(hasKnownSensorSize({}), false);
  });
});
