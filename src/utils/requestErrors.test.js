import assert from "node:assert/strict";
import test from "node:test";

import { brandProblem, errorText, loadError, rateLimitText, retryAfterSeconds } from "./requestErrors.js";

const apiError = (status, code, message = `API error: ${status}`, extra = {}) =>
  Object.assign(new Error(message), { status, code, ...extra });
const limited = (retryAfter) => apiError(429, "RATE_LIMITED", "Too many requests. Please try again later.", { retryAfter });

test("Retry-After is read as whole seconds; anything else is unknown", () => {
  assert.equal(retryAfterSeconds("60"), 60);
  assert.equal(retryAfterSeconds("0"), null);
  assert.equal(retryAfterSeconds(null), null);
  assert.equal(retryAfterSeconds(""), null);
  assert.equal(retryAfterSeconds("-5"), null);
  assert.equal(retryAfterSeconds("Wed, 21 Oct 2026 07:28:00 GMT"), null);
});

test("too many requests: says how long to wait, never less than the server asked", () => {
  assert.equal(rateLimitText(limited(1)), "Too many requests. Try again in 1 second.");
  assert.equal(rateLimitText(limited(45)), "Too many requests. Try again in 45 seconds.");
  assert.equal(rateLimitText(limited(60)), "Too many requests. Try again in 1 minute.");
  assert.equal(rateLimitText(limited(61)), "Too many requests. Try again in 2 minutes.");
  assert.equal(rateLimitText(limited(3600)), "Too many requests. Try again in 1 hour.");
  assert.equal(rateLimitText(limited(3601)), "Too many requests. Try again in 2 hours.");
  assert.equal(rateLimitText(limited(null)), "Too many requests. Wait a minute and try again.");
});

test("a 429 without a code is a rate limit too, one with another code is not", () => {
  assert.equal(rateLimitText(apiError(429)), "Too many requests. Wait a minute and try again.");
  assert.equal(rateLimitText(apiError(429, "PHONE_LIMIT_REACHED", "At most 10 new phones a day")), null);
  assert.equal(rateLimitText(apiError(500)), null);
  assert.equal(rateLimitText(undefined), null);
});

test("a failed action shows the backend's message, else the fallback", () => {
  assert.equal(errorText(apiError(409, "X", "Already taken"), "Could not save."), "Already taken");
  assert.equal(errorText(apiError(500), "Could not save."), "Could not save.");
  assert.equal(errorText(Object.assign(new Error("API error: network"), { network: true }), "Could not save."),
    "Could not save. Check your connection and try again.");
  assert.equal(errorText(limited(30), "Could not save."), "Too many requests. Try again in 30 seconds.");
  assert.equal(errorText(apiError(429, "PHONE_LIMIT_REACHED", "At most 10 new phones a day"), "Could not save."), "At most 10 new phones a day");
  assert.equal(errorText(undefined, "Could not save."), "Could not save.");
});

test("a page that failed to load keeps its own message, except for a rate limit", () => {
  assert.equal(loadError(limited(120), "Could not load reviews."), "Too many requests. Try again in 2 minutes.");
  assert.equal(loadError(apiError(500, "INTERNAL", "Internal error"), "Could not load reviews."), "Could not load reviews.");
});

test("brands: a taken name and a brand in use are named", () => {
  assert.equal(brandProblem(apiError(409, "BRAND_EXISTS", "A brand with this name already exists"), "Nokia", "Could not save the brand."),
    "There is already a brand called Nokia.");
  assert.equal(brandProblem(apiError(409, "BRAND_IN_USE", "This brand still has phones."), "Nokia", "Could not delete the brand."),
    "Nokia still has phones. Move or delete them first.");
  assert.equal(brandProblem(limited(5), "Nokia", "x"), "Too many requests. Try again in 5 seconds.");
  assert.equal(brandProblem(apiError(500), "Nokia", "Could not save the brand."), "Could not save the brand.");
});
