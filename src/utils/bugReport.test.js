import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { routeMeta } from "../seo/meta.js";
import {
  CRASH_MAX,
  ISSUE_REPOS,
  SCREENSHOTS_MAX,
  SCREENSHOT_MAX_BYTES,
  addScreenshots,
  bugReportProblem,
  crashDetails,
  descriptionProblem,
  issueDraft,
  pagePath,
  reportFacts,
  sendScreenshots,
  withStackTrace,
} from "./bugReport.js";

const failure = (status, code) => Object.assign(new Error("Backend text"), { status, code });
const offline = Object.assign(new Error("API error: network"), { network: true });
const picture = (name, extra = {}) => ({ name, type: "image/png", size: 1000, lastModified: 1, ...extra });

describe("the description", () => {
  test("says how much is needed when there is too little, without counting spaces around it", () => {
    const tooShort = "Describe the problem in 10 to 2000 characters.";
    for (const text of ["", "test", "123456789", "   test       "]) assert.equal(descriptionProblem(text), tooShort, JSON.stringify(text));
  });

  test("has no problem with enough text", () => {
    assert.equal(descriptionProblem("1234567890"), "");
    assert.equal(descriptionProblem("The photos don't load on my phone"), "");
  });
});

describe("the page a report is about", () => {
  test("only a path on this site, without its parameters", () => {
    assert.equal(pagePath("/phone/1"), "/phone/1");
    assert.equal(pagePath("/reset-password?token=secret"), "/reset-password");
    assert.equal(pagePath("/a#access_token=secret"), "/a");
    assert.equal(pagePath(`/${"x".repeat(400)}`).length, 300);
    for (const other of [undefined, null, 7, "", "https://other.site/", { a: 1 }]) assert.equal(pagePath(other), null);
  });
});

describe("crash details", () => {
  test("the message, where it happened and the components, without the parameters of addresses", () => {
    const error = new TypeError("GET https://api.mobilens.tech/a.jpg?exp=1&sig=secret failed");
    error.stack = `${error}\n    at f (https://mobilens.tech/assets/index.js?v=secret:12:34)`;
    const text = crashDetails(error, "\n    at PhoneCard\n    at Home");
    assert.equal(text, [
      "TypeError: GET https://api.mobilens.tech/a.jpg failed",
      "    at f (https://mobilens.tech/assets/index.js:12:34)",
      "",
      "Components:",
      "    at PhoneCard",
      "    at Home",
    ].join("\n"));
  });

  test("Firefox and Safari leave the message out of the stack, so it is added", () => {
    const error = Object.assign(new Error("broken"), { stack: "f@https://mobilens.tech/assets/index.js:1:2" });
    assert.equal(crashDetails(error), "Error: broken\nf@https://mobilens.tech/assets/index.js:1:2");
  });

  test("anything can be thrown", () => {
    assert.equal(crashDetails("text"), "text");
    assert.equal(crashDetails(undefined), "undefined");
    assert.equal(crashDetails(Object.assign(new Error("x"), { stack: undefined })), "Error: x");
    assert.equal(crashDetails(Object.create(null)), "Unknown error");
  });

  test("no longer than the backend takes", () => {
    assert.equal(crashDetails(Object.assign(new Error("x"), { stack: "y".repeat(50_000) })).length, CRASH_MAX);
  });
});

describe("screenshots", () => {
  test("at most three", () => {
    const { files, problem } = addScreenshots([picture("a")], [picture("b"), picture("c"), picture("d")]);
    assert.deepEqual(files.map((f) => f.name), ["a", "b", "c"]);
    assert.equal(files.length, SCREENSHOTS_MAX);
    assert.match(problem, /3 images/);
  });

  test("only JPEG, PNG and WebP up to 10 MB; the others are named", () => {
    const { files, problem } = addScreenshots([], [
      picture("a.gif", { type: "image/gif" }), picture("b.png", { size: SCREENSHOT_MAX_BYTES + 1 }), picture("c.webp", { type: "image/webp", size: SCREENSHOT_MAX_BYTES }),
    ]);
    assert.deepEqual(files.map((f) => f.name), ["c.webp"]);
    assert.match(problem, /a\.gif/);
    assert.match(problem, /b\.png.*10 MB/);
  });

  test("the same file isn't added twice, and good files leave no problem", () => {
    assert.deepEqual(addScreenshots([picture("a")], [picture("a"), picture("b")]).files.map((f) => f.name), ["a", "b"]);
    assert.equal(addScreenshots([picture("a")], [picture("a")]).problem, "");
  });

  test("each goes to its own place; failed ones keep it, and only those worth it are tried again", async () => {
    const errors = { b: offline, c: failure(400, "INVALID_IMAGE") };
    const sent = [];
    const waiting = ["a", "b", "c"].map((name, i) => ({ file: picture(name), position: i + 1 }));
    const failed = await sendScreenshots(waiting, async ({ file, position }) => {
      sent.push([file.name, position]);
      if (errors[file.name]) throw errors[file.name];
    });
    assert.deepEqual(sent, [["a", 1], ["b", 2], ["c", 3]]);
    assert.deepEqual(failed.map((f) => [f.file.name, f.position, f.retry]), [["b", 2, true], ["c", 3, false]]);
    assert.match(failed[0].reason, /connection/);
    assert.match(failed[1].reason, /damaged/);

    const late = await sendScreenshots(waiting.slice(0, 1), async () => { throw failure(403, "INVALID_UPLOAD_TOKEN"); });
    assert.equal(late[0].retry, false);
  });
});

test("problems with sending are in plain words", () => {
  assert.match(bugReportProblem(offline), /connection/);
  assert.match(bugReportProblem(Object.assign(failure(429, "RATE_LIMITED"), { retryAfter: 1800 })), /30 minutes/);
  assert.match(bugReportProblem({ ...failure(400, "INVALID_FIELD"), data: { field: "contactEmail" } }), /e-mail/);
  assert.match(bugReportProblem(failure(500)), /Could not send/);
});

// ── Admin panel ──────────────────────────────────────────────────────────────

const report = {
  id: "r1", kind: "wrong_specs", source: "android", description: "SECRET words", contactEmail: "guest@example.com", reporter: { name: "Jan", email: "jan@example.com" },
  appVersion: "1.2 (30)", system: "Android 16", device: "samsung SM-S931B", page: null, lens: "Main", crash: "SECRET crash", phone: { brandName: "Samsung", modelName: "Galaxy S25" },
  cameraReportUrl: "https://api/secret", screenshots: [{ position: 1, url: "https://api/secret" }],
};

test("the facts of a report leave out what wasn't sent", () => {
  assert.deepEqual(reportFacts(report), [
    ["App", "Android 1.2 (30)"], ["System", "Android 16"], ["Device", "samsung SM-S931B"], ["Lens", "Main"],
  ]);
  assert.deepEqual(reportFacts({ source: "web", page: "/compare" }), [["App", "Website"], ["Page", "/compare"]]);
});

test("a GitHub issue starts with the facts and nothing about or from the reporter", () => {
  const { repo, title, body } = issueDraft(report);
  assert.deepEqual([repo, title], ["android-app", ""]);
  assert.equal(body, "\n\n---\nApp: Android 1.2 (30)\nSystem: Android 16\nDevice: samsung SM-S931B\nLens: Main\nReport: r1");
  assert.doesNotMatch(body, /SECRET|secret|Jan|example/);
  assert.equal(issueDraft({ source: "web" }).repo, "frontend-web");
  assert.equal(issueDraft({ source: "ios" }).repo, "ios-app");
});

test("public repositories are marked", () => {
  assert.deepEqual(ISSUE_REPOS.filter((repo) => repo.isPublic).map((repo) => repo.value), ["backend-api", "frontend-web"]);
});

test("the stack trace is added as code, whatever it contains", () => {
  assert.equal(withStackTrace("Text", "a\nb"), "Text\n\n```\na\nb\n```");
  assert.equal(withStackTrace("", "a ```` b"), "`````\na ```` b\n`````");
});

test("the page has a title and isn't for search engines", () => {
  const meta = routeMeta("/report-bug");
  assert.deepEqual([meta.title, meta.noindex], ["Report a bug | Mobilens", true]);
});
