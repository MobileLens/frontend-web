import assert from "node:assert/strict";
import test from "node:test";

import { NO_NOTIFICATIONS, addNotifications, badgeText, markRead, notificationView } from "./notifications.js";

const phone = { id: "p1", brandName: "Google", modelName: "Pixel 9" };
const review = { id: "r1", title: "Two weeks later" };
const make = (type, payload = {}, extra = {}) => ({ id: "n", type, payload, read: false, phone: null, review: null, ...extra });
const view = (...args) => notificationView(make(...args));

test("a camera decision names the phone and links to it", () => {
  assert.deepEqual(view("camera_reviewed", { status: "approved" }, { phone }),
    { text: "Your camera in Google Pixel 9 was approved.", reason: "", link: "/phone/p1" });
  assert.deepEqual(view("camera_reviewed", { status: "rejected", reason: "Wrong sensor" }, { phone }),
    { text: "Your camera in Google Pixel 9 was rejected.", reason: "Wrong sensor", link: "/phone/p1" });
});

test("a phone or review that no longer exists: no name and no link", () => {
  assert.deepEqual(view("camera_reviewed", { status: "approved", smartphoneId: "gone" }),
    { text: "Your camera submission was approved.", reason: "", link: null });
  assert.deepEqual(view("review_status", { status: "hidden", reviewId: "gone" }),
    { text: "Your review was hidden by a moderator.", reason: "", link: null });
});

test("a review's new status, with the moderator's reason", () => {
  const of = (status, payload = {}) => view("review_status", { status, ...payload }, { review });
  assert.equal(of("published").text, "Your review “Two weeks later” was published.");
  assert.deepEqual(of("draft", { reason: "Add a photo" }),
    { text: "Your review “Two weeks later” was returned to drafts.", reason: "Add a photo", link: "/review/r1" });
  assert.equal(of("hidden").text, "Your review “Two weeks later” was hidden by a moderator.");
  assert.equal(of("something").text, "The status of your review “Two weeks later” changed.");
});

test("reviewer offers and roles", () => {
  assert.deepEqual(view("promotion_offer", { offerId: "o" }),
    { text: "You are invited to become a reviewer. Accept or decline it in your account.", reason: "", link: "/account" });
  assert.equal(view("promotion_decision", { decision: "accepted" }).text, "Your reviewer invitation was accepted.");
  assert.equal(view("promotion_decision", { decision: "rejected" }).text, "Your reviewer invitation was declined.");
  assert.equal(view("promotion_decision", { decision: "accepted" }).link, "/admin_panel?tab=users");
  assert.equal(view("role_changed", { newRole: "moderator" }).text, "Your role is now Moderator.");
  assert.equal(view("role_changed", {}).text, "Your role has changed.");
});

test("photo decisions count the photos collected in one notification", () => {
  const of = (payload, extra = { phone }) => view("photo_reviewed", payload, extra).text;
  assert.equal(of({ status: "verified", count: 1 }), "Your photo from Google Pixel 9 was approved.");
  assert.equal(of({ status: "verified", count: 3 }), "3 of your photos from Google Pixel 9 were approved.");
  assert.equal(of({ status: "deleted", count: 1 }), "Your photo from Google Pixel 9 was deleted by a moderator.");
  assert.equal(of({ status: "deleted", count: 2 }, {}), "2 of your photos were deleted by a moderator.");
  assert.equal(of({ status: "verified" }), "Your photo from Google Pixel 9 was approved.");
  assert.equal(view("photo_reviewed", { status: "deleted", count: 1, reason: "Blurry" }, { phone }).reason, "Blurry");
});

test("comments name the author, and the latest one when there are more", () => {
  const of = (payload, extra = { review }) => view("review_comment", payload, extra);
  assert.deepEqual(of({ authorName: "Ann", count: 1 }),
    { text: "Ann commented on your review “Two weeks later”.", reason: "", link: "/review/r1" });
  assert.equal(of({ authorName: "Ann", count: 4 }).text, "4 new comments on your review “Two weeks later”, the latest by Ann.");
  assert.equal(of({ count: 1 }, {}).text, "Someone commented on your review.");
});

test("an unknown type or a broken payload is still shown, without a link", () => {
  assert.deepEqual(view("brand_new_type", { reason: 5 }), { text: "New notification.", reason: "", link: null });
  assert.equal(notificationView({ id: "n", type: "camera_reviewed" }).text, "The status of your camera submission changed.");
});

test("the badge: nothing at 0, a cap for large numbers", () => {
  assert.equal(badgeText(0), "");
  assert.equal(badgeText(7), "7");
  assert.equal(badgeText(99), "99");
  assert.equal(badgeText(100), "99+");
});

const rows = (from, count) => Array.from({ length: count }, (_, i) => ({ id: `n${from + i}`, read: false }));

test("pages add up; a full page means there may be more", () => {
  const first = addNotifications(NO_NOTIFICATIONS, { data: rows(0, 30), page: 1, limit: 30 });
  assert.deepEqual([first.items.length, first.nextPage, first.hasMore], [30, 2, true]);
  const second = addNotifications(first, { data: rows(30, 4), page: 2, limit: 30 });
  assert.deepEqual([second.items.length, second.nextPage, second.hasMore], [34, 3, false]);
});

test("a notification that arrived meanwhile shifts the pages: no repeats, and the rest still loads", () => {
  const first = addNotifications(NO_NOTIFICATIONS, { data: rows(0, 30), page: 1, limit: 30 });
  const second = addNotifications(first, { data: rows(29, 30), page: 2, limit: 30 });
  assert.equal(second.items.length, 59);
  assert.equal(new Set(second.items.map((item) => item.id)).size, 59);
  assert.deepEqual([second.nextPage, second.hasMore], [3, true]);
});

test("page 1 replaces the list", () => {
  const old = addNotifications(NO_NOTIFICATIONS, { data: rows(0, 3), page: 1, limit: 30 });
  assert.deepEqual(addNotifications(old, { data: rows(9, 1), page: 1, limit: 30 }).items.map((item) => item.id), ["n9"]);
});

test("marking as read: one, or all; the others are left as they are", () => {
  const items = rows(0, 3);
  assert.deepEqual(markRead(items, "n1").map((item) => item.read), [false, true, false]);
  assert.deepEqual(markRead(items).map((item) => item.read), [true, true, true]);
  assert.deepEqual(items.map((item) => item.read), [false, false, false]);
});
