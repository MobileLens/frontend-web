// The rules and texts of reporting and blocking, as in the Android app.
import { formatAperture, formatEquivalentFocal, formatMegapixels, sortCameras } from "./camera.js";
import { phoneName, photoCameraLabel, round } from "./format.js";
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

// What to offer on a review or comment. Visitors get everything: choosing something takes them to the login page.
// authorDeleted comes from the backend; the name "Deleted Account" proves nothing, anyone can use it.
export function contentActions({ authorId, authorDeleted }, { userId, signedIn }) {
  const maybeOwn = signedIn && (!userId || userId === authorId);
  const author = !maybeOwn && Boolean(authorId) && !authorDeleted;
  return { report: !maybeOwn, reportUser: author, block: author };
}

// What to offer on a gallery photo. isMine is missing on a backend that can't block uploaders yet.
export function photoActions({ isMine }) {
  return { report: isMine !== true, block: isMine === false };
}

// The lenses to choose from when reporting a phone: [{ id, label: "Telephoto · 120 mm · f/2.8" }], as ordered on its page.
export function lensChoices(cameras) {
  return sortCameras(cameras ?? []).map((camera) => ({
    id: camera.id,
    label: [photoCameraLabel({ cameraType: camera.type, facing: camera.facing }), formatEquivalentFocal(camera), formatAperture(camera)]
      .filter((text) => text !== "—").join(" · "),
  }));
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
    CAMERA_NOT_FOUND: "This lens is no longer listed. Choose another one.",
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

const KINDS = { review: "Review", comment: "Comment", photo: "Photo", phone: "Phone", user: "User" };

// "Lens: Telephoto · 18.6 mm (120 mm equivalent) · f/2.8 · 12 MP"; empty when the report names no lens.
function reportedLens({ cameraId, camera }) {
  if (!cameraId) return "";
  if (!camera) return "The reported lens no longer exists";
  const equivalent = camera.equivalentFocalLengthMm ? ` (${Math.round(camera.equivalentFocalLengthMm)} mm equivalent)` : "";
  return `Lens: ${[
    photoCameraLabel({ cameraType: camera.type, facing: camera.facing }),
    camera.focalLengthMm && `${round(camera.focalLengthMm, 2)} mm${equivalent}`,
    camera.aperture && `f/${round(camera.aperture, 2)}`,
    camera.resolutionMp && formatMegapixels(camera.resolutionMp),
  ].filter(Boolean).join(" · ")}`;
}

// How a report shows what it is about: { kind, title, link, note }. The API tells moderators who uploaded a photo;
// it is left out here, because uploaders are kept private.
export function reportTarget(report) {
  const { targetType, target } = report;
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
    case "user":
      return { kind, title: target.name, link: null, note: [target.role !== "user" && target.role, target.banned && "banned"].filter(Boolean).join(" · ") };
    default:
      return { kind, title: phoneName(target), link: `/phone/${target.id}`, note: reportedLens(report) };
  }
}
