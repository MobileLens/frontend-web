import assert from "node:assert/strict";
import test from "node:test";

import { keepPreviews, loadPageOrLast, usersQuery, withoutRow } from "./adminPages.js";

// A list of `total` rows served by page, which records what was asked for.
function server(total) {
  const asked = [];
  const load = async (page, limit) => {
    asked.push(page);
    const ids = Array.from({ length: total }, (_, i) => i + 1);
    return { data: ids.slice((page - 1) * limit, page * limit), page, limit, total };
  };
  return { asked, load };
}

test("a page is loaded as asked", async () => {
  const { asked, load } = server(45);
  assert.deepEqual((await loadPageOrLast(load, 2, 20)).data.length, 20);
  assert.deepEqual(asked, [2]);
});

test("a page emptied in the meantime: the last one there is", async () => {
  const { asked, load } = server(40);
  const result = await loadPageOrLast(load, 3, 20);
  assert.deepEqual([result.page, result.data.length], [2, 20]);
  assert.deepEqual(asked, [3, 2]);
});

test("an empty list is asked for once on page 1, and ends on page 1 from any other", async () => {
  const first = server(0);
  assert.equal((await loadPageOrLast(first.load, 1, 20)).page, 1);
  assert.deepEqual(first.asked, [1]);
  assert.equal((await loadPageOrLast(server(0).load, 5, 20)).page, 1);
});

test("a handled row leaves the page and the count once", () => {
  const page = { data: [{ id: "a" }, { id: "b" }], page: 1, limit: 50, total: 70 };
  const next = withoutRow(page, "a");
  assert.deepEqual([next.data, next.total, next.page], [[{ id: "b" }], 69, 1]);
  assert.equal(withoutRow(next, "a").total, 69);
  assert.equal(withoutRow(null, "a"), null);
});

test("photos already shown keep their signed links, so a refilled page doesn't download them again", () => {
  const shown = { data: [{ id: "a", url: "old", thumbUrl: "oldThumb", exifIso: 100 }] };
  const loaded = { total: 2, data: [{ id: "a", url: "new", thumbUrl: "newThumb", exifIso: 200 }, { id: "b", url: "b", thumbUrl: null }] };
  assert.deepEqual(keepPreviews(shown, loaded), {
    total: 2,
    data: [{ id: "a", url: "old", thumbUrl: "oldThumb", exifIso: 200 }, { id: "b", url: "b", thumbUrl: null }],
  });
  assert.equal(keepPreviews(null, loaded), loaded);
});

test("users: only the filters in use are sent, and deleted accounts are left out unless asked for", () => {
  const query = (options) => Object.fromEntries(new URLSearchParams(usersQuery({ page: 1, limit: 25, ...options })));
  assert.deepEqual(query({}), { page: "1", limit: "25", deleted: "0" });
  assert.deepEqual(query({ q: "  Żak & co ", role: "admin", showDeleted: true, page: 3 }),
    { page: "3", limit: "25", q: "Żak & co", role: "admin" });
  assert.equal(query({ q: "x".repeat(150) }).q.length, 100);
});
