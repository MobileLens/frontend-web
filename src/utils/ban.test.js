import assert from "node:assert/strict";
import { test } from "node:test";
import { banMessage } from "./ban.js";
import { formatDateTime } from "./format.js";

test("a ban with an end date, a permanent one and one without details", () => {
  const expiresAt = "2027-01-05T12:00:00.000Z";
  assert.equal(banMessage({ reason: "Spam", expiresAt }), `Your account has been banned until ${formatDateTime(expiresAt)}. Reason: Spam`);
  assert.equal(banMessage({ reason: "Spam", expiresAt: null }), "Your account has been banned permanently. Reason: Spam");
  assert.equal(banMessage(null), "Your account has been banned.");
});
