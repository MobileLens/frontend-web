// The rules and texts of the panel's first page.

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const BAN_ENDS_SOON_MS = 7 * DAY_MS;

const counted = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

// "12 minutes", "5 hours", "6 days"; "" without a valid date.
export function timeSince(value, now) {
  const since = value ? new Date(value).getTime() : NaN;
  if (Number.isNaN(since)) return "";
  const passed = now - since;
  if (passed < MINUTE_MS) return "less than a minute"; // also when the server's clock is ahead
  if (passed < HOUR_MS) return counted(Math.floor(passed / MINUTE_MS), "minute");
  if (passed < DAY_MS) return counted(Math.floor(passed / HOUR_MS), "hour");
  return counted(Math.floor(passed / DAY_MS), "day");
}

// queues: { reports: { count, oldestAt }, … } from the API.
export function waitingSummary(queues, now) {
  const waiting = Object.values(queues).filter((queue) => queue.count > 0);
  const total = waiting.reduce((sum, queue) => sum + queue.count, 0);
  if (total === 0) return "Nothing is waiting. All queues are clear.";

  const oldest = waiting.map((queue) => queue.oldestAt).filter(Boolean).sort((a, b) => new Date(a) - new Date(b))[0];
  const age = timeSince(oldest, now);
  const start = `${counted(total, "thing is", "things are")} waiting`;
  if (!age) return `${start}.`;
  return total === 1 ? `${start}, for ${age}.` : `${start}. The oldest has waited ${age}.`;
}

// Reports of one thing come next to each other; a preview shows the thing once.
export function reportedThings(reports, limit) {
  const seen = new Map();
  for (const report of reports) {
    const key = `${report.targetType}:${report.targetId}`;
    if (!seen.has(key)) seen.set(key, report);
  }
  return [...seen.values()].slice(0, limit);
}

// Active bans that end within a week, the first to end first.
export function bansEndingSoon(bans, now) {
  return bans
    .filter((ban) => ban.active && ban.expiresAt && new Date(ban.expiresAt) - now <= BAN_ENDS_SOON_MS)
    .sort((a, b) => new Date(a.expiresAt) - new Date(b.expiresAt));
}

const REPORTED = { review: "a review", comment: "a comment", photo: "a photo", phone: "a phone", user: "a user" };

// one / many: without a name; named: what comes before the name of a single thing ("" = the name alone);
// from: joins the name also to several things, when it says where they belong ("3 photos from Pixel 10").
const REPORT = { one: "a report", many: "reports" };
const BUG = { one: "a bug report", many: "bug reports" };
const REVIEW = { one: "a review", many: "reviews", named: "the review" };
const PHOTO = { one: "a photo", many: "photos", from: "from" };
const CAMERA = { one: "a camera", many: "cameras", from: "of" };
const PHONE = { one: "a phone", many: "phones", named: "" };
const USER = { one: "a user", many: "users", named: "" };

const ACTIONS = {
  report_resolved: ["resolved", REPORT],
  report_dismissed: ["dismissed", REPORT],
  bug_resolved: ["resolved", BUG],
  bug_dismissed: ["dismissed", BUG],
  review_published: ["published", REVIEW],
  review_returned: ["returned", { ...REVIEW, end: "to its author", endMany: "to their authors" }],
  review_hidden: ["hid", REVIEW],
  review_deleted: ["deleted", REVIEW],
  comment_deleted: ["deleted", { one: "a comment", many: "comments", from: "on" }],
  photo_verified: ["verified", PHOTO],
  photo_deleted: ["deleted", PHOTO],
  camera_approved: ["approved", CAMERA],
  camera_rejected: ["rejected", CAMERA],
  camera_deleted: ["deleted", CAMERA],
  phone_verified: ["verified", PHONE],
  phone_deleted: ["deleted", PHONE],
  user_banned: ["banned", USER],
  user_unbanned: ["lifted the ban on", USER],
  role_changed: ["changed", { one: "a user's role", many: "roles", named: "the role of" }],
  account_deleted: ["deleted", { one: "an account", many: "accounts" }],
};

// Moderators can't open a review that isn't published, so only these lead to one.
const OPENS_REVIEW = new Set(["review_published", "comment_deleted"]);

function targetLink(action, target) {
  if (target?.reviewId) return OPENS_REVIEW.has(action) ? `/review/${target.reviewId}` : null;
  return target?.smartphoneId ? `/phone/${target.smartphoneId}` : null;
}

function reportedWhat({ about }) {
  if (about === "wrong_specs") return "a wrong-specs report";
  return REPORTED[about] ? `a report about ${REPORTED[about]}` : null;
}

// { before, name, link, after }: "verified 3 photos from" + "Pixel 10". name is "" when there is nothing to name.
function describe({ action, count, target }) {
  const [verb, thing] = ACTIONS[action] ?? ["made", { one: "a decision", many: "decisions" }];
  const name = target?.label || "";
  const view = (what, shown = "") => ({
    before: [verb, what].filter(Boolean).join(" "),
    name: shown,
    link: shown ? targetLink(action, target) : null,
    after: (count > 1 ? thing.endMany : thing.end) ?? "",
  });

  const things = count > 1 ? `${count} ${thing.many}` : thing.one;
  if (name && thing.from) return view(`${things} ${thing.from}`, name);
  if (count > 1) return view(things);
  if (name && thing.named !== undefined) return view(thing.named, name);
  return view((target && reportedWhat(target)) || things);
}

/**
 * Lines for the list of decisions, newest first. The same decision made several times in a row by one person is one line,
 * so checking 30 photos doesn't hide everything else. Things that belong to different phones or reviews lose the name.
 */
export function decisionLines(actions) {
  const groups = [];
  for (const { id, action, actor, target, createdAt } of actions) {
    const last = groups.at(-1);
    if (last && last.action === action && last.actorId === (actor?.id ?? null)) {
      last.count += 1;
      const same = target && last.target && target.label === last.target.label && targetLink(action, target) === targetLink(action, last.target);
      if (!same) last.target = null;
    } else {
      groups.push({ id, action, actorId: actor?.id ?? null, actor: actor?.name || "A former member", target, createdAt, count: 1 });
    }
  }
  return groups.map((group) => ({ id: group.id, actor: group.actor, createdAt: group.createdAt, ...describe(group) }));
}
