import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  REPORT_DETAILS_MAX,
  REPORT_REASONS,
  blockProblem,
  contentActions,
  lensChoices,
  photoActions,
  reasonLabel,
  reportProblem,
  reportTarget,
  unblockProblem,
  uploaderBlockProblem,
  withoutAuthor,
} from "./moderation.js";

const failure = (status, code, message = "Backend text") => Object.assign(new Error(message), { status, code });
const offline = Object.assign(new Error("API error: network"), { network: true });

describe("what can be done with someone's review or comment", () => {
  const theirs = { authorId: "them", authorDeleted: false };

  test("another person's content can be reported, and its author reported or blocked", () => {
    assert.deepEqual(contentActions(theirs, { userId: "me", signedIn: true }), { report: true, reportUser: true, block: true });
  });

  test("visitors are offered everything; choosing something asks them to log in", () => {
    assert.deepEqual(contentActions(theirs, { userId: undefined, signedIn: false }), { report: true, reportUser: true, block: true });
  });

  test("nothing for one's own content", () => {
    assert.deepEqual(contentActions(theirs, { userId: "them", signedIn: true }), { report: false, reportUser: false, block: false });
  });

  test("nothing until it is known who is signed in: it could be their own", () => {
    assert.deepEqual(contentActions(theirs, { userId: undefined, signedIn: true }), { report: false, reportUser: false, block: false });
  });

  test("a deleted account can't be reported or blocked, whatever its name", () => {
    const viewer = { userId: "me", signedIn: true };
    assert.deepEqual(contentActions({ ...theirs, authorDeleted: true }, viewer), { report: true, reportUser: false, block: false });
    assert.deepEqual(contentActions({ ...theirs, authorName: "Deleted Account" }, viewer), { report: true, reportUser: true, block: true });
  });

  test("a backend that doesn't send authorDeleted yet", () => {
    assert.deepEqual(contentActions({ authorId: "them" }, { userId: "me", signedIn: true }), { report: true, reportUser: true, block: true });
  });

  test("without an author there is nobody to report or block", () => {
    assert.deepEqual(contentActions({ authorId: null }, { userId: "me", signedIn: true }), { report: true, reportUser: false, block: false });
  });
});

test("gallery photos: nothing on one's own, only a report when the backend doesn't say whose it is", () => {
  assert.deepEqual(photoActions({ isMine: true }), { report: false, block: false });
  assert.deepEqual(photoActions({ isMine: false }), { report: true, block: true });
  assert.deepEqual(photoActions({}), { report: true, block: false });
});

test("the lenses to choose from when reporting a phone, in the order of its page", () => {
  const lens = (over) => ({ facing: "back", type: "wide", focalLengthMm: 5, cropFactor: 5, aperture: 1.8, ...over });
  assert.deepEqual(lensChoices([
    lens({ id: "front", facing: "front", aperture: null }),
    lens({ id: "tele", type: "tele", focalLengthMm: 10, cropFactor: 12, cropFactorSource: "estimated" }),
    lens({ id: "unknown", type: "macro", cropFactor: null }),
    lens({ id: "wide" }),
  ]), [
    { id: "wide", label: "Wide (main) · 25 mm · f/1.8" },
    { id: "tele", label: "Telephoto · ≈120 mm · f/1.8" },
    { id: "unknown", label: "Macro · f/1.8" },
    { id: "front", label: "Front · Wide (main) · 25 mm" },
  ]);
  assert.deepEqual(lensChoices(undefined), []);
});

test("the reasons are the ones the backend takes, each with a label", () => {
  assert.deepEqual(REPORT_REASONS.map((reason) => reason.value), ["spam", "offensive", "wrong_data", "copyright", "privacy", "other"]);
  assert.ok(REPORT_REASONS.every((reason) => reason.label));
  assert.equal(REPORT_DETAILS_MAX, 1000);
  assert.equal(reasonLabel("spam"), "Spam or advertising");
  assert.equal(reasonLabel("something_new"), "something_new");
});

describe("messages", () => {
  test("a report: sent before, gone, too many, session over, offline, anything else", () => {
    assert.match(reportProblem(failure(409, "ALREADY_REPORTED")), /already reported/);
    for (const code of ["REVIEW_NOT_FOUND", "COMMENT_NOT_FOUND", "SMARTPHONE_NOT_FOUND", "NOT_FOUND"]) {
      assert.match(reportProblem(failure(404, code)), /no longer available/);
    }
    assert.match(reportProblem(failure(404, "USER_NOT_FOUND")), /no longer available/);
    assert.match(reportProblem(failure(404, "CAMERA_NOT_FOUND")), /lens is no longer listed/);
    assert.match(reportProblem(failure(429, "RATE_LIMITED")), /Too many requests/);
    assert.match(reportProblem(failure(401, "UNAUTHORIZED")), /Log in again/);
    assert.match(reportProblem(offline), /connection/);
    assert.equal(reportProblem(failure(500, undefined, "API error: 500")), "Could not send the report. Try again.");
  });

  test("a block of an author", () => {
    assert.match(blockProblem(failure(400, "CANNOT_BLOCK")), /can't be blocked/);
    assert.match(blockProblem(failure(404, "USER_NOT_FOUND")), /nothing to block/);
    assert.match(blockProblem(failure(429, "RATE_LIMITED")), /Too many requests/);
    assert.match(blockProblem(offline), /connection/);
  });

  test("a block of an uploader", () => {
    assert.match(uploaderBlockProblem(failure(400, "CANNOT_BLOCK")), /your own photo/);
    assert.match(uploaderBlockProblem(failure(404, "NOT_FOUND")), /no longer in the gallery/);
    assert.match(uploaderBlockProblem(offline), /connection/);
  });

  test("unblocking", () => {
    assert.match(unblockProblem(offline), /connection/);
    assert.match(unblockProblem(failure(429, "RATE_LIMITED")), /Too many requests/);
    assert.equal(unblockProblem(failure(500, undefined, "API error: 500")), "Could not unblock. Try again.");
  });
});

test("a blocked author's comments go, and the count with them", () => {
  const comments = { data: [{ id: 1, authorId: "a" }, { id: 2, authorId: "b" }, { id: 3, authorId: "a" }], page: 1, total: 60 };
  assert.deepEqual(withoutAuthor(comments, "a"), { data: [{ id: 2, authorId: "b" }], page: 1, total: 58 });
  assert.deepEqual(withoutAuthor(comments, "nobody"), comments);
});

describe("what a report is about, for moderators", () => {
  test("a review, a comment and a phone link to their page", () => {
    assert.deepEqual(
      reportTarget({ targetType: "review", targetId: "r", target: { id: "r", title: "Great zoom", status: "hidden", author: { id: "a", name: "Ann" } } }),
      { kind: "Review", title: "Great zoom", link: "/review/r", note: "by Ann · hidden" },
    );
    assert.deepEqual(
      reportTarget({ targetType: "comment", targetId: "c", target: { id: "c", content: "Buy now", reviewId: "r", author: { id: "a", name: "Ann" } } }),
      { kind: "Comment", title: "Buy now", link: "/review/r", note: "by Ann" },
    );
    // merged after the report: the phone it went to
    assert.deepEqual(
      reportTarget({ targetType: "phone", targetId: "old", target: { id: "new", brandName: "Google", modelName: "Pixel 9" } }),
      { kind: "Phone", title: "Google Pixel 9", link: "/phone/new", note: "" },
    );
  });

  test("a photo links to its phone and doesn't say who uploaded it", () => {
    assert.deepEqual(
      reportTarget({ targetType: "photo", targetId: "p", target: { id: "p", status: "verified", smartphoneId: "s", uploader: { id: "a", name: "Ann" } } }),
      { kind: "Photo", title: "Gallery photo", link: "/phone/s", note: "" },
    );
  });

  test("a phone report says which lens it is about", () => {
    const report = { targetType: "phone", targetId: "s", target: { id: "s", brandName: "Google", modelName: "Pixel 9" }, cameraId: "c" };
    const tele = { id: "c", type: "tele", facing: "back", focalLengthMm: 18.6, equivalentFocalLengthMm: 119.6, aperture: 2.8, resolutionMp: 12 };
    const note = (camera) => reportTarget({ ...report, camera }).note;
    assert.equal(note(tele), "Lens: Telephoto · 18.6 mm (120 mm equivalent) · f/2.8 · 12 MP");
    assert.equal(note({ ...tele, type: "wide", facing: "front", equivalentFocalLengthMm: null, aperture: null, resolutionMp: null }),
      "Lens: Front · Wide (main) · 18.6 mm");
    assert.equal(note(null), "The reported lens no longer exists");
    assert.equal(reportTarget({ ...report, cameraId: null, camera: null }).note, "");
  });

  test("a user has no page to link to; a role above user and a ban are pointed out", () => {
    const user = (over) => reportTarget({ targetType: "user", targetId: "a", target: { id: "a", name: "Ann", role: "user", banned: false, ...over } });
    assert.deepEqual(user({}), { kind: "User", title: "Ann", link: null, note: "" });
    assert.equal(user({ banned: true }).note, "banned");
    assert.equal(user({ role: "moderator", banned: true }).note, "moderator · banned");
    assert.deepEqual(reportTarget({ targetType: "user", targetId: "a", target: null }), {
      kind: "User", title: "No longer exists", link: null, note: "",
    });
  });

  test("content that is gone", () => {
    assert.deepEqual(reportTarget({ targetType: "comment", targetId: "c", target: null }), {
      kind: "Comment", title: "No longer exists", link: null, note: "",
    });
  });
});
