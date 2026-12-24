import assert from "node:assert/strict";
import test from "node:test";

import { SORT_OPTIONS } from "./catalogueFilter.js";
import { phoneViews } from "./format.js";

const phone = { viewCount: 9000, recentViewCount: 1234 };

test("trending shows the views it sorts by, and says which period they are from", () => {
  assert.equal(phoneViews(phone, "trending"), "1,234 views in 30 days");
  assert.equal(phoneViews({ viewCount: 5, recentViewCount: 1 }, "trending"), "1 view in 30 days");
  assert.equal(phoneViews({ viewCount: 5, recentViewCount: 0 }, "trending"), "0 views in 30 days");
});

test("other orders show all-time views", () => {
  for (const sort of ["name", "brand", "new", undefined]) assert.equal(phoneViews(phone, sort), "9,000 views");
});

test("a backend that doesn't send recent views: all-time views, without a period", () => {
  assert.equal(phoneViews({ viewCount: 9000 }, "trending"), "9,000 views");
  assert.equal(phoneViews({ viewCount: 1, recentViewCount: null }, "trending"), "1 view");
});

test("the order has the same name as on the home page", () => {
  assert.equal(SORT_OPTIONS.find((option) => option.value === "trending").label, "Trending");
});
