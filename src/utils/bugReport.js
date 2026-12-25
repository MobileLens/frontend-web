// The rules and texts of reporting a bug, and of handling the reports in the admin panel.
import { rateLimitText } from "./requestErrors.js";

// The backend's limits.
export const DESCRIPTION_MIN = 10;
export const DESCRIPTION_MAX = 2000;
export const CRASH_MAX = 20_000;
export const SCREENSHOTS_MAX = 3;
export const SCREENSHOT_MAX_BYTES = 10 * 1024 * 1024;
export const SCREENSHOT_TYPES = ["image/jpeg", "image/png", "image/webp"];
const PAGE_MAX = 300;

// The page as a path. Its parameters can hold a token (the password reset link), so they are never sent.
export function pagePath(path) {
  if (typeof path !== "string" || !path.startsWith("/")) return null;
  return path.replace(/[?#].*$/s, "").slice(0, PAGE_MAX);
}

// The backend does the same; see withoutParameters in its routes/bugReports.ts. The line and column stay.
const withoutParameters = (text) => text
  .replace(/(https?:\/\/[^\s?#"'<>()]*)[?#][^\s"'<>)]*?(:\d+:\d+)?(?=[\s"'<>)]|$)/g, "$1$2")
  .replace(/[?#][^\s"'<>()?#=]+=[^\s"'<>)]*/g, "");

function errorTitle(error) {
  try {
    return String(error);
  } catch {
    return "Unknown error"; // an object without a text
  }
}

// What a crashed page says about itself: the error, its stack, and React's components.
export function crashDetails(error, componentStack) {
  const title = errorTitle(error);
  const stack = typeof error?.stack === "string" ? error.stack.trimEnd() : "";
  const text = [
    stack.startsWith(title) ? stack : [title, stack].filter(Boolean).join("\n"),
    componentStack?.trim() && `\nComponents:\n${componentStack.replace(/^\n+/, "").trimEnd()}`,
  ].filter(Boolean).join("\n");
  return withoutParameters(text).slice(0, CRASH_MAX);
}

const sameFile = (a, b) => a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;

// Adds picked files to the chosen ones: { files, problem }, where problem says what was left out and why.
export function addScreenshots(chosen, picked) {
  const files = [...chosen];
  const problems = [];
  let tooMany = false;
  for (const file of picked) {
    if (files.some((other) => sameFile(other, file))) continue;
    if (!SCREENSHOT_TYPES.includes(file.type)) problems.push(`${file.name} is not a JPEG, PNG or WebP image.`);
    else if (file.size > SCREENSHOT_MAX_BYTES) problems.push(`${file.name} is larger than 10 MB.`);
    else if (files.length === SCREENSHOTS_MAX) tooMany = true;
    else files.push(file);
  }
  if (tooMany) problems.push(`You can add up to ${SCREENSHOTS_MAX} images.`);
  return { files, problem: problems.join(" ") };
}

const FILE_PROBLEMS = {
  INVALID_IMAGE: "the file is damaged",
  UNSUPPORTED_MEDIA_TYPE: "the file is not a JPEG, PNG or WebP image",
  FILE_TOO_LARGE: "the file is larger than 10 MB",
  INVALID_UPLOAD_TOKEN: "the time to add images to this report has passed",
  REPORT_NOT_FOUND: "the report no longer exists",
};

/**
 * Sends the images of a saved report one by one; one that fails doesn't stop the others.
 * items: [{ file, position }]. Returns those that failed, with a reason and whether trying again makes sense.
 */
export async function sendScreenshots(items, upload) {
  const failed = [];
  for (const item of items) {
    try {
      await upload(item);
    } catch (err) {
      const refused = FILE_PROBLEMS[err?.code];
      failed.push({ ...item, retry: !refused, reason: refused ?? (err?.network ? "there was no connection" : "something went wrong") });
    }
  }
  return failed;
}

const DESCRIPTION_LENGTH = `Describe the problem in ${DESCRIPTION_MIN} to ${DESCRIPTION_MAX} characters.`;

// What to tell someone who sends too little; "" = nothing is wrong. The field itself stops at the maximum.
export function descriptionProblem(description) {
  return description.trim().length < DESCRIPTION_MIN ? DESCRIPTION_LENGTH : "";
}

export function bugReportProblem(err) {
  if (err?.network) return "Could not reach the server. Check your connection and try again.";
  const limited = rateLimitText(err);
  if (limited) return limited;
  if (err?.code === "INVALID_FIELD" && err.data?.field === "contactEmail") return "Check your e-mail address, or leave it empty.";
  if (err?.code === "INVALID_FIELD" && err.data?.field === "description") return DESCRIPTION_LENGTH;
  return "Could not send the report. Try again.";
}

// ── Admin panel ──────────────────────────────────────────────────────────────

export const SOURCE_LABELS = { web: "Website", android: "Android", ios: "iOS" };
export const KIND_LABELS = { bug: "Bug", wrong_specs: "Wrong specs" };

// What the app added to a report by itself, as [name, value]; missing values are left out.
export function reportFacts(report) {
  return [
    ["App", [SOURCE_LABELS[report.source] ?? report.source, report.appVersion].filter(Boolean).join(" ")],
    ["System", report.system],
    ["Device", report.device],
    ["Page", report.page],
    ["Lens", report.lens],
  ].filter(([, value]) => value);
}

export const ISSUE_TITLE_MAX = 256;
export const ISSUE_BODY_MAX = 30_000;
export const ISSUE_REPOS = [
  { value: "backend-api", isPublic: true },
  { value: "frontend-web", isPublic: true },
  { value: "android-app", isPublic: false },
  { value: "ios-app", isPublic: false },
];

const REPO_OF = { web: "frontend-web", android: "android-app", ios: "ios-app" };

// An issue to start from. The reporter's words, name, address and files are never put in it: whoever writes the issue
// describes the problem, and the id leads back to the report in the panel.
export function issueDraft(report) {
  const facts = reportFacts(report).map(([name, value]) => `${name}: ${value}`);
  return {
    repo: REPO_OF[report.source] ?? "backend-api",
    title: "",
    body: ["\n\n---", ...facts, `Report: ${report.id}`].join("\n"),
  };
}

// The body with the stack trace as a code block, fenced with more backticks than the trace itself has.
export function withStackTrace(body, crash) {
  const longest = Math.max(2, ...(crash.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(longest + 1);
  return `${body}${body ? "\n\n" : ""}${fence}\n${crash}\n${fence}`;
}
