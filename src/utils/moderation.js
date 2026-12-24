// The rules and texts of reporting and blocking, as in the Android app.
import { rateLimitText } from "./requestErrors.js";

export const REPORT_DETAILS_MAX = 1000; // the backend's limit

export const REPORT_REASONS = [
  { value: "spam", label: "Spam or advertising" },
  { value: "offensive", label: "Offensive or hateful content" },
  { value: "wrong_data", label: "Wrong or misleading information" },
  { value: "copyright", label: "Copyright infringement" },
  { value: "privacy", label: "Private information or privacy violation" },
  { value: "other", label: "Something else" },
];

export function reasonLabel(value) {
  return REPORT_REASONS.find((reason) => reason.value === value)?.label ?? value;
}

// What to offer on a review or comment. Visitors get both: choosing one takes them to the login page.
// authorDeleted comes from the backend; the name "Deleted Account" proves nothing, anyone can use it.
export function contentActions({ authorId, authorDeleted }, { userId, signedIn }) {
  const maybeOwn = signedIn && (!userId || userId === authorId);
  return { report: !maybeOwn, block: !maybeOwn && Boolean(authorId) && !authorDeleted };
}

// What to offer on a gallery photo. isMine is missing on a backend that can't block uploaders yet.
export function photoActions({ isMine }) {
  return { report: isMine !== true, block: isMine === false };
}

function problem(err, texts, fallback) {
  if (err?.network) return "Could not reach the server. Check your connection and try again.";
  if (err?.status === 401) return "Your session has ended. Log in again.";
  const limited = rateLimitText(err);
  if (limited) return limited;
  return texts[err?.code] ?? texts[err?.status] ?? fallback;
}

export function reportProblem(err) {
  return problem(err, {
    ALREADY_REPORTED: "You have already reported this. A moderator will look at it.",
    404: "This is no longer available, so it can't be reported.",
  }, "Could not send the report. Try again.");
}

export function blockProblem(err) {
  return problem(err, {
    CANNOT_BLOCK: "This user can't be blocked.",
    USER_NOT_FOUND: "This user has no public reviews or comments any more, so there is nothing to block.",
  }, "Could not block this user. Try again.");
}

export function uploaderBlockProblem(err) {
  return problem(err, {
    CANNOT_BLOCK: "This is your own photo.",
    404: "This photo is no longer in the gallery, so its uploader can't be blocked from here.",
  }, "Could not block the uploader. Try again.");
}

export function unblockProblem(err) {
  return problem(err, {}, "Could not unblock. Try again.");
}

// A page of comments ({ data, total, … }) without one author's.
export function withoutAuthor(comments, authorId) {
  const data = comments.data.filter((comment) => comment.authorId !== authorId);
  return { ...comments, data, total: comments.total - (comments.data.length - data.length) };
}

const KINDS = { review: "Review", comment: "Comment", photo: "Photo", phone: "Phone" };

// How a report shows what it is about: { kind, title, link, note }. The API tells moderators who uploaded a photo;
// it is left out here, because uploaders are kept private.
export function reportTarget({ targetType, target }) {
  const kind = KINDS[targetType] ?? targetType;
  if (!target) return { kind, title: "No longer exists", link: null, note: "" };

  const by = target.author && `by ${target.author.name}`;
  switch (targetType) {
    case "review":
      return {
        kind, title: target.title, link: `/review/${target.id}`,
        note: [by, target.status !== "published" && target.status].filter(Boolean).join(" · "),
      };
    case "comment":
      return { kind, title: target.content, link: `/review/${target.reviewId}`, note: by || "" };
    case "photo":
      return { kind, title: "Gallery photo", link: `/phone/${target.smartphoneId}`, note: "" };
    default:
      return { kind, title: [target.brandName, target.modelName].filter(Boolean).join(" "), link: `/phone/${target.id}`, note: "" };
  }
}
