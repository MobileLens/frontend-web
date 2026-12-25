import assert from "node:assert/strict";
import { test } from "node:test";
import { bansEndingSoon, decisionLines, reportedThings, timeSince, waitingSummary } from "./overview.js";

const NOW = Date.parse("2026-12-25T12:00:00Z");
const before = (days, hours = 0, minutes = 0) => new Date(NOW - ((days * 24 + hours) * 60 + minutes) * 60_000).toISOString();

test("how long something has waited", () => {
  assert.equal(timeSince(before(0), NOW), "less than a minute");
  assert.equal(timeSince(before(0, 0, -3), NOW), "less than a minute"); // the server's clock is ahead
  assert.equal(timeSince(before(0, 0, 1), NOW), "1 minute");
  assert.equal(timeSince(before(0, 0, 59), NOW), "59 minutes");
  assert.equal(timeSince(before(0, 1), NOW), "1 hour");
  assert.equal(timeSince(before(0, 23, 59), NOW), "23 hours");
  assert.equal(timeSince(before(1), NOW), "1 day");
  assert.equal(timeSince(before(6, 20), NOW), "6 days");
  for (const missing of [null, undefined, "", "soon"]) assert.equal(timeSince(missing, NOW), "");
});

test("the summary adds up the queues and names the longest wait", () => {
  const none = { count: 0, oldestAt: null };
  assert.equal(waitingSummary({ reports: none, photos: none }, NOW), "Nothing is waiting. All queues are clear.");
  assert.equal(waitingSummary({ reports: none, photos: { count: 1, oldestAt: before(2) } }, NOW), "1 thing is waiting, for 2 days.");
  assert.equal(
    waitingSummary({ reports: { count: 3, oldestAt: before(2) }, photos: { count: 8, oldestAt: before(6) }, phones: none }, NOW),
    "11 things are waiting. The oldest has waited 6 days.",
  );
  assert.equal(waitingSummary({ phones: { count: 2, oldestAt: null } }, NOW), "2 things are waiting.");
});

test("a thing reported several times is previewed once", () => {
  const report = (id, targetType, targetId) => ({ id, targetType, targetId });
  const reports = [report(1, "comment", "a"), report(2, "comment", "a"), report(3, "photo", "a"), report(4, "phone", "b"), report(5, "user", "c")];
  assert.deepEqual(reportedThings(reports, 3).map((r) => r.id), [1, 3, 4]);
});

test("bans ending within a week, the first to end first", () => {
  const ban = (id, days, over) => ({ id, active: true, expiresAt: days === null ? null : before(-days), ...over });
  const bans = [ban("late", 8), ban("six", 6), ban("one", 1), ban("permanent", null), ban("over", -1, { active: false })];
  assert.deepEqual(bansEndingSoon(bans, NOW).map((b) => b.id), ["one", "six"]);
});

const anna = { id: "u1", name: "Anna" }, tom = { id: "u2", name: "Tom" };
let nextId = 1;
const act = (action, target = null, actor = anna) => ({ id: nextId++, action, actor, target, createdAt: before(0) });
const pixel = { type: "photo", id: "p", label: "Pixel 10", smartphoneId: "s1" };
const said = (...actions) => decisionLines(actions).map((l) => [l.actor, l.before, l.name, l.after].filter(Boolean).join(" "));

test("each decision reads as a sentence, with or without the thing it was about", () => {
  const review = { type: "review", id: "r", label: "One month", reviewId: "r" };
  const troll = { type: "user", id: "t", label: "Troll" };
  const cases = [
    ["report_resolved", { type: "report", about: "comment", label: null }, "resolved a report about a comment", "resolved a report"],
    ["report_dismissed", { type: "report", about: "user", label: null }, "dismissed a report about a user", "dismissed a report"],
    ["bug_resolved", { type: "bug", about: "wrong_specs", label: null }, "resolved a wrong-specs report", "resolved a bug report"],
    ["bug_dismissed", { type: "bug", about: "bug", label: null }, "dismissed a bug report", "dismissed a bug report"],
    ["review_published", review, "published the review One month", "published a review"],
    ["review_returned", review, "returned the review One month to its author", "returned a review to its author"],
    ["review_hidden", review, "hid the review One month", "hid a review"],
    ["review_deleted", null, "deleted a review", "deleted a review"],
    ["comment_deleted", review, "deleted a comment on One month", "deleted a comment"],
    ["photo_verified", pixel, "verified a photo from Pixel 10", "verified a photo"],
    ["photo_deleted", pixel, "deleted a photo from Pixel 10", "deleted a photo"],
    ["camera_approved", pixel, "approved a camera of Pixel 10", "approved a camera"],
    ["camera_rejected", pixel, "rejected a camera of Pixel 10", "rejected a camera"],
    ["camera_deleted", pixel, "deleted a camera of Pixel 10", "deleted a camera"],
    ["phone_verified", pixel, "verified Pixel 10", "verified a phone"],
    ["phone_deleted", null, "deleted a phone", "deleted a phone"],
    ["user_banned", troll, "banned Troll", "banned a user"],
    ["user_unbanned", troll, "lifted the ban on Troll", "lifted the ban on a user"],
    ["role_changed", troll, "changed the role of Troll", "changed a user's role"],
    ["account_deleted", null, "deleted an account", "deleted an account"],
    ["added_later", troll, "made a decision", "made a decision"],
  ];
  for (const [action, target, text, gone] of cases) {
    assert.deepEqual(said(act(action, target)), [`Anna ${text}`], action);
    assert.deepEqual(said(act(action, null)), [`Anna ${gone}`], action);
  }
  assert.deepEqual(said(act("phone_deleted", null, null)), ["A former member deleted a phone"]);
});

test("the same decision in a row by one person is one line, dated by the newest", () => {
  const galaxy = { ...pixel, id: "g", label: "Galaxy S24", smartphoneId: "s2" };
  const [a, b, c] = [act("photo_verified", pixel), act("photo_verified", { ...pixel, id: "p2" }), act("photo_verified", pixel)];
  assert.deepEqual(said(a, b, c), ["Anna verified 3 photos from Pixel 10"]);
  assert.equal(decisionLines([a, b, c])[0].id, a.id);
  assert.deepEqual(said(act("photo_verified", pixel), act("photo_verified", galaxy), act("photo_verified", pixel)), ["Anna verified 3 photos"]);
  assert.deepEqual(said(act("photo_verified", pixel), act("photo_verified", pixel, tom), act("photo_deleted", pixel, tom)),
    ["Anna verified a photo from Pixel 10", "Tom verified a photo from Pixel 10", "Tom deleted a photo from Pixel 10"]);
  assert.deepEqual(said(act("report_resolved"), act("report_resolved")), ["Anna resolved 2 reports"]);
  assert.deepEqual(said(act("review_returned"), act("review_returned")), ["Anna returned 2 reviews to their authors"]);
  assert.deepEqual(decisionLines([]), []);
});

test("links lead only to pages every moderator can open", () => {
  const review = { type: "review", id: "r", label: "One month", reviewId: "r" };
  const link = (action, target) => decisionLines([act(action, target)])[0].link;
  assert.equal(link("review_published", review), "/review/r");
  assert.equal(link("comment_deleted", review), "/review/r");
  assert.equal(link("review_hidden", review), null);
  assert.equal(link("review_returned", review), null);
  assert.equal(link("photo_verified", pixel), "/phone/s1");
  assert.equal(link("user_banned", { type: "user", id: "t", label: "Troll" }), null);
  assert.equal(link("photo_verified", null), null);
});
