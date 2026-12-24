import assert from "node:assert/strict";
import test from "node:test";

import { pictureSource, sourceProblem, sourceValues } from "./pictureSource.js";

const full = { imageSourceUrl: "https://example.com/pixel", imageAuthor: "Ann", imageLicence: "CC BY 4.0" };
const empty = { imageSourceUrl: "", imageAuthor: "", imageLicence: "" };

test("the form starts with what the phone has", () => {
  assert.deepEqual(pictureSource({ ...full, imageAuthor: null, modelName: "Pixel" }), { ...full, imageAuthor: "" });
  assert.deepEqual(pictureSource(undefined), empty);
});

test("a new picture needs a source, an author and a licence", () => {
  assert.equal(sourceProblem(full, { newPicture: true }), "");
  assert.equal(sourceProblem({ ...full, imageSourceUrl: " " }, { newPicture: true }), "Enter where the picture comes from.");
  assert.equal(sourceProblem({ ...full, imageAuthor: "" }, { newPicture: true }), "Enter the picture's author.");
  assert.equal(sourceProblem({ ...full, imageLicence: "" }, { newPicture: true }), "Enter the picture's licence.");
});

test("a picture that is already there may stay without them", () => {
  assert.equal(sourceProblem(empty, { newPicture: false }), "");
});

test("the source must be a web address", () => {
  for (const imageSourceUrl of ["example.com/a", "ftp://example.com/a", "javascript:alert(1)", "not a link"]) {
    assert.equal(sourceProblem({ ...full, imageSourceUrl }, { newPicture: false }), "The source must be an address starting with http:// or https://.", imageSourceUrl);
  }
  assert.equal(sourceProblem({ ...full, imageSourceUrl: " http://example.com " }, { newPicture: false }), "");
});

test("values are trimmed and an emptied field is cleared", () => {
  assert.deepEqual(sourceValues({ imageSourceUrl: " https://example.com ", imageAuthor: "  ", imageLicence: "CC0" }),
    { imageSourceUrl: "https://example.com", imageAuthor: null, imageLicence: "CC0" });
});
