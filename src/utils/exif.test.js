import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { readCameraFromExif } from "./exif.js";

const bytes = (text) => [...text].map((character) => character.charCodeAt(0));
const u32be = (value) => [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
const u32le = (value) => u32be(value).reverse();

// Little-endian TIFF: IFD0 with Make and Model, both stored after the directory.
function tiff(make, model) {
  const makeBytes = [...bytes(make), 0];
  const modelBytes = [...bytes(model), 0];
  const dataAt = 8 + 2 + 2 * 12 + 4;
  const entry = (tag, length, offset) => [tag & 0xff, tag >> 8, 2, 0, ...u32le(length), ...u32le(offset)];
  return [
    0x49, 0x49, 42, 0, ...u32le(8),
    2, 0,
    ...entry(0x010f, makeBytes.length, dataAt),
    ...entry(0x0110, modelBytes.length, dataAt + makeBytes.length),
    0, 0, 0, 0,
    ...makeBytes,
    ...modelBytes,
  ];
}

// The CRC isn't checked by the reader, so it is left at zero.
const pngChunk = (type, data) => [...u32be(data.length), ...bytes(type), ...data, 0, 0, 0, 0];
const png = (...chunks) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...chunks.flat()]).buffer;
const IHDR = pngChunk("IHDR", new Array(13).fill(0));
const IDAT = pngChunk("IDAT", [1, 2, 3, 4, 5]);
const IEND = pngChunk("IEND", []);

const expected = { make: "Google", model: "Pixel 9" };

describe("readCameraFromExif", () => {
  test("PNG: an eXIf chunk before the image data", () => {
    assert.deepEqual(readCameraFromExif(png(IHDR, pngChunk("eXIf", tiff("Google", "Pixel 9")), IDAT, IEND)), expected);
  });

  test("PNG: an eXIf chunk after the image data", () => {
    assert.deepEqual(readCameraFromExif(png(IHDR, IDAT, IDAT, pngChunk("eXIf", tiff("Google", "Pixel 9")), IEND)), expected);
  });

  test("PNG: nothing after IEND, and a truncated chunk gives null", () => {
    assert.equal(readCameraFromExif(png(IHDR, IDAT, IEND, pngChunk("eXIf", tiff("Google", "Pixel 9")))), null);
    const whole = new Uint8Array(png(IHDR, IDAT, pngChunk("eXIf", tiff("Google", "Pixel 9")), IEND));
    assert.equal(readCameraFromExif(whole.slice(0, whole.length - 30).buffer), null);
    assert.equal(readCameraFromExif(png(IHDR, IDAT)), null);
  });

  test("WebP: the EXIF chunk, after an odd-sized chunk and its padding", () => {
    const exif = [...bytes("Exif"), 0, 0, ...tiff("Google", "Pixel 9")];
    const chunks = [
      ...bytes("VP8X"), ...u32le(3), 0, 0, 0, 0,
      ...bytes("EXIF"), ...u32le(exif.length), ...exif,
    ];
    const file = new Uint8Array([...bytes("RIFF"), ...u32le(4 + chunks.length), ...bytes("WEBP"), ...chunks]).buffer;
    assert.deepEqual(readCameraFromExif(file), expected);
  });

  test("a truncated JPEG gives null instead of throwing", () => {
    const segment = [...bytes("Exif"), 0, 0, ...tiff("Google", "Pixel 9")];
    const length = segment.length + 2;
    const jpeg = [0xff, 0xd8, 0xff, 0xe1, length >> 8, length & 0xff, ...segment, 0xff, 0xda, 0, 2];
    assert.deepEqual(readCameraFromExif(new Uint8Array(jpeg).buffer), expected);

    // Cut inside the TIFF directory, and inside a segment header.
    for (const end of [12, 16, 20, 24, 30, 40]) {
      assert.doesNotThrow(() => readCameraFromExif(new Uint8Array(jpeg.slice(0, end)).buffer));
      assert.equal(readCameraFromExif(new Uint8Array(jpeg.slice(0, end)).buffer), null, `cut at ${end}`);
    }
    assert.equal(readCameraFromExif(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 0x45, 0x78, 0x69, 0x66, 0, 0]).buffer), null);
  });
});
