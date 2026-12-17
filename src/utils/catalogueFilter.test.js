import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  EMPTY_FILTER,
  FILTER_PRESETS,
  decodeFilter,
  encodeFilter,
  everyLensVideoValues,
  filterChips,
  isPresetActive,
  searchBody,
  togglePreset,
} from "./catalogueFilter.js";

const preset = (id) => FILTER_PRESETS.find((item) => item.id === id);
const on = (filter, ...ids) => ids.reduce((current, id) => togglePreset(preset(id), current), filter);

describe("sensor rounding", () => {
  const camera = (constraint) => searchBody({ ...EMPTY_FILTER, lens: { wide: constraint } }).cameras[0];

  test("widens each sensor bound by 5 %, as the Android app does", () => {
    const body = camera({ sensorFrom: 2, sensorTo: 1.5 });
    assert.equal(body.sensorDenominatorMax, 2.1);
    assert.equal(body.sensorDenominatorMin, 1.425);
  });

  test("one size picked as both ends takes in its neighbours of the same class", () => {
    const body = camera({ sensorFrom: 1.5, sensorTo: 1.5 });
    assert.equal(body.sensorDenominatorMin, 1.425);
    assert.equal(body.sensorDenominatorMax, 1.575);
  });

  test("an open side stays open", () => {
    const body = camera({ sensorFrom: 1.5 });
    assert.equal(body.sensorDenominatorMax, 1.575);
    assert.equal("sensorDenominatorMin" in body, false);
  });
});

describe("quick presets", () => {
  test("a lens preset sets its option and requires the lens", () => {
    const filter = on(EMPTY_FILTER, "longTele");
    assert.deepEqual(filter.lenses, ["tele"]);
    assert.deepEqual(filter.lens.tele, { focalMin: 100 });
    assert.equal(isPresetActive(preset("longTele"), filter), true);
  });

  test("turning a preset off takes away what it set, and a lens left empty", () => {
    assert.deepEqual(prune(on(EMPTY_FILTER, "longTele", "longTele")), prune(EMPTY_FILTER));
    assert.deepEqual(prune(on(EMPTY_FILTER, "variableMain", "variableMain")), prune(EMPTY_FILTER));
    assert.deepEqual(prune(on(EMPTY_FILTER, "allRear4k60", "allRear4k60")), prune(EMPTY_FILTER));
  });

  test("presets on the same lens stay on together", () => {
    const filter = on(EMPTY_FILTER, "longTele", "largeTeleSensor");
    assert.deepEqual(filter.lens.tele, { focalMin: 100, sensorFrom: 2 });
    assert.equal(isPresetActive(preset("longTele"), filter), true);
    assert.equal(isPresetActive(preset("largeTeleSensor"), filter), true);

    const off = on(filter, "longTele");
    assert.deepEqual(off.lens.tele, { sensorFrom: 2 });
    assert.deepEqual(off.lenses, ["tele"]);
  });

  test("a lens another preset still wants stays when one is turned off", () => {
    const filter = on(EMPTY_FILTER, "threeCameras", "longTele");
    assert.equal(isPresetActive(preset("threeCameras"), filter), true);

    const off = on(filter, "longTele");
    assert.deepEqual(off.lenses, ["ultrawide", "tele"]);
    assert.equal(isPresetActive(preset("threeCameras"), off), true);
  });

  test("a preset that only requires lenses stays off over the user's own lens options", () => {
    const filter = { ...EMPTY_FILTER, lenses: ["tele"], lens: { tele: { focalMin: 70 } } };
    assert.equal(isPresetActive(preset("threeCameras"), filter), false);
    assert.equal(togglePreset(preset("threeCameras"), filter), filter);
  });

  test("a preset bound clears the user's bound it would turn around", () => {
    const filter = { ...EMPTY_FILTER, lenses: ["tele"], lens: { tele: { focalMin: 50, focalMax: 85 } } };
    assert.deepEqual(on(filter, "longTele").lens.tele, { focalMin: 100 });

    const wide = { ...EMPTY_FILTER, lens: { wide: { sensorFrom: 2, sensorTo: 1.3 } } };
    assert.deepEqual(on(wide, "largeMainSensor").lens.wide, { sensorFrom: 1.5, sensorTo: 1.3 });
    const small = { ...EMPTY_FILTER, lens: { wide: { sensorTo: 1.7 } } };
    assert.deepEqual(on(small, "largeMainSensor").lens.wide, { sensorFrom: 1.5 });
  });
});

const prune = (filter) => JSON.parse(encodeFilter(filter) || "{}");

describe("decodeFilter", () => {
  test("round-trips an encoded filter", () => {
    const filter = {
      ...EMPTY_FILTER,
      brands: ["b1", 7],
      lenses: ["tele"],
      lens: { wide: { focalMin: 24, apertureMax: 4, ois: ["optical"], video: { width: 3840, fps: 60 } }, tele: { zoom: true } },
      anyVideo: { width: 1920 },
      front: { resolutionMin: 12 },
      twoFront: true,
    };
    assert.deepEqual(decodeFilter(encodeFilter(filter)), filter);
  });

  test("empty, invalid JSON or a non-object gives the default filter", () => {
    for (const text of ["", "{", "null", "[]", "5", '"x"']) {
      assert.deepEqual(decodeFilter(text), EMPTY_FILTER, text);
    }
  });

  test("values of the wrong type fall back to their default instead of crashing the page", () => {
    const cases = [
      '{"lens":null}',
      '{"lenses":null}',
      '{"brands":5}',
      '{"brands":"ab"}',
      '{"anyVideo":null}',
      '{"front":null}',
      '{"lens":{"wide":null,"tele":5}}',
      '{"lens":{"wide":{"apertureMin":"2"}},"front":{"focalMin":"x","video":7}}',
      '{"allVideo":{"width":"4K"},"releaseFrom":3}',
    ];

    for (const text of cases) {
      const filter = decodeFilter(text);
      assert.doesNotThrow(() => searchBody(filter), text);
      assert.doesNotThrow(() => filterChips(filter, new Map()), text);
    }

    assert.deepEqual(decodeFilter('{"brands":"ab"}').brands, []);
    assert.deepEqual(decodeFilter('{"lenses":["tele","wide","bogus"]}').lenses, ["tele"]);
    assert.deepEqual(decodeFilter('{"lens":{"wide":{"apertureMin":"2","focalMin":26}}}').lens, { wide: { focalMin: 26 } });
  });
});

describe("everyLensVideoValues", () => {
  const facets = (wide, ultrawide) => ({
    types: {
      wide: { count: 3, videoMaxFpsByWidth: wide },
      ultrawide: { count: 3, videoMaxFpsByWidth: ultrawide },
    },
  });

  test("offers only resolutions both lenses film, at the lower of the two frame rates", () => {
    const values = everyLensVideoValues(facets({ 1920: 240, 3840: 60 }, { 1920: 30, 3840: null }));
    assert.deepEqual(values.widths, [1920]);
    assert.deepEqual(values.frameRates(1920), [30]);
    assert.deepEqual(values.frameRates(3840), []);
  });

  test("a lens type without video data does not narrow the list", () => {
    assert.deepEqual(everyLensVideoValues(facets({ 1920: 120, 3840: 60 }, {})).widths, [1920, 3840]);
  });

  test("no resolution in common offers nothing", () => {
    const values = everyLensVideoValues(facets({ 3840: 60 }, { 1920: 30 }));
    assert.deepEqual(values.widths, []);
    assert.deepEqual(values.frameRates(undefined), []);
  });
});
