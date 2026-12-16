import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { EMPTY_FILTER, decodeFilter, encodeFilter, everyLensVideoValues, filterChips, searchBody } from "./catalogueFilter.js";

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
