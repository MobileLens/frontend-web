import { formatDateTime } from "./format.js";

// What a banned user is told at sign-in. ban: { reason, expiresAt } from the backend; expiresAt null = no
// end date. After an e-mail link there are no details, only that the account is banned.
export function banMessage(ban) {
  const until = formatDateTime(ban?.expiresAt);
  const length = until ? ` until ${until}` : ban?.expiresAt === null ? " permanently" : "";
  const reason = ban?.reason?.trim();
  return `Your account has been banned${length}.${reason ? ` Reason: ${reason}` : ""}`;
}
