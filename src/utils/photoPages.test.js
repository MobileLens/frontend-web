import assert from "node:assert/strict";
import { test } from "node:test";

import { NO_PHOTOS, addPage, startOver } from "./photoPages.js";

const page = (ids, total) => ({ data: ids.map((id) => ({ id })), total });
const ids = (state) => state.photos.map((photo) => photo.id);

test("pages add up without repeats", () => {
  const first = addPage(NO_PHOTOS, 1, page(["a", "b"], 4));
  const second = addPage(first, 2, page(["b", "c", "d"], 4));

  assert.deepEqual(ids(first), ["a", "b"]);
  assert.deepEqual(ids(second), ["a", "b", "c", "d"]);
  assert.deepEqual([second.total, second.pages, second.loading, second.error], [4, 2, false, false]);
});

test("a page with nothing new ends the list, whatever the total says", () => {
  const first = addPage(NO_PHOTOS, 1, page(["a", "b"], 5));
  assert.equal(addPage(first, 2, page(["b"], 5)).total, 2);
});

test("after a block the photo goes at once and the gallery loads again from its first page", () => {
  const shown = addPage(addPage(NO_PHOTOS, 1, page(["a", "b"], 5)), 2, page(["c", "d"], 5));
  const waiting = startOver(shown, "b");

  assert.deepEqual(ids(waiting), ["a", "c", "d"]);
  // pages: 0, so trying again after a failure asks for page 1, not for a page after the old ones
  assert.deepEqual([waiting.total, waiting.pages, waiting.loading, waiting.error], [4, 0, true, false]);

  // the uploader's other photo, "d", goes when the answer arrives
  const reloaded = addPage(waiting, 1, page(["a", "c"], 3));
  assert.deepEqual(ids(reloaded), ["a", "c"]);
  assert.equal(reloaded.total, 3);
});

test("a photo that isn't in this gallery takes nothing away, but the gallery still loads again", () => {
  const shown = addPage(NO_PHOTOS, 1, page(["a", "b"], 5));
  const waiting = startOver(shown, "elsewhere");

  assert.deepEqual(ids(waiting), ["a", "b"]);
  assert.deepEqual([waiting.total, waiting.pages, waiting.loading], [5, 0, true]);
});

test("blocking the uploader of every photo leaves an empty gallery", () => {
  const waiting = startOver(addPage(NO_PHOTOS, 1, page(["a"], 1)), "a");
  assert.deepEqual([ids(waiting), waiting.total], [[], 0]);
  assert.equal(addPage(waiting, 1, page([], 0)).total, 0);
});
