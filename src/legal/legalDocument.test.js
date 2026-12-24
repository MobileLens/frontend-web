import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { routeMeta, STATIC_PATHS } from "../seo/meta.js";
import { LEGAL_DRAFT, legalLanguage, parseLegalDocument } from "./legalDocument.js";

const read = (name) => readFileSync(new URL(`./${name}.md`, import.meta.url), "utf8");
const NAMES = ["terms.en", "terms.pl", "privacy.en", "privacy.pl", "delete-account.en", "delete-account.pl"];
const TABLES = { terms: 0, privacy: 2, "delete-account": 1 };

test("the language in the address wins over the browser's", () => {
  assert.equal(legalLanguage("pl", ["en-US"]), "pl");
  assert.equal(legalLanguage("en", ["pl-PL"]), "en");
});

test("without a supported language in the address, the browser's first supported one is used", () => {
  assert.equal(legalLanguage(null, ["pl-PL", "en"]), "pl");
  assert.equal(legalLanguage(null, ["de", "pl"]), "pl");
  assert.equal(legalLanguage("xx", ["en-GB", "pl"]), "en");
});

test("anything else reads English", () => {
  assert.equal(legalLanguage(null, ["de-DE"]), "en");
  assert.equal(legalLanguage(null, undefined), "en");
  assert.equal(legalLanguage(null, ["plx"]), "en");
});

test("splits off the title and the tables, keeping the order", () => {
  const { title, blocks } = parseLegalDocument(
    "# Name\r\n\r\nIntro\r\n\r\n| A | B |\r\n|---|---|\r\n| 1 | **2** |\r\n| 3 | |\r\n\r\nAfter\r\n",
  );
  assert.equal(title, "Name");
  assert.deepEqual(blocks, [
    { text: "Intro" },
    { head: ["A", "B"], rows: [["1", "**2**"], ["3", ""]] },
    { text: "After" },
  ]);
});

test("makes e-mail addresses links", () => {
  assert.deepEqual(parseLegalDocument("# T\n\nWrite to a@b.tech.").blocks, [{ text: "Write to <a@b.tech>." }]);
});

for (const name of NAMES) {
  test(`${name}: every table is read and every row is complete`, () => {
    const { title, blocks } = parseLegalDocument(read(name));
    assert.ok(title.includes("Mobilens"));
    assert.equal(blocks.filter((block) => block.rows).length, TABLES[name.split(".")[0]]);
    for (const block of blocks) {
      if (block.rows) for (const row of block.rows) assert.equal(row.length, block.head.length);
      else assert.doesNotMatch(block.text, /^\|/m);
    }
  });
}

test("both languages have the same sections, steps and table rows", () => {
  const outline = (name) => read(name).match(/^(## \d*|\d+\.|- |\|)/gm);
  for (const kind of Object.keys(TABLES)) assert.deepEqual(outline(`${kind}.pl`), outline(`${kind}.en`));
});

// Google Play asks for this page: it has to name the app and work without signing in.
test("the deletion page names the app and offers a way without the app or a password", () => {
  for (const name of ["delete-account.en", "delete-account.pl"]) {
    assert.match(read(name), /^# .*Mobilens/);
    assert.match(read(name), /contact@mobilens\.tech/);
  }
});

test("the privacy policy links to the deletion page", () => {
  for (const name of ["privacy.en", "privacy.pl"]) assert.match(read(name), /\(https:\/\/mobilens\.tech\/delete-account\)/);
});

// To publish: fill in every [placeholder], remove the draft notes, then set LEGAL_DRAFT to false.
test("the documents are marked as drafts exactly while something in them is unfinished", () => {
  const unfinished = NAMES.filter((name) => /\[[^\]]+\](?!\()|^>/m.test(read(name)));
  assert.equal(LEGAL_DRAFT, unfinished.length > 0, `unfinished: ${unfinished.join(", ") || "none"}`);
});

test("the pages have their own titles, and search engines skip them while they are drafts", () => {
  for (const [path, title] of [["/terms", "Terms of Service | Mobilens"], ["/privacy", "Privacy Policy | Mobilens"], ["/delete-account", "Delete your account | Mobilens"]]) {
    assert.ok(STATIC_PATHS.includes(path));
    assert.equal(routeMeta(path).title, title);
    assert.equal(routeMeta(path).noindex, LEGAL_DRAFT);
  }
});
