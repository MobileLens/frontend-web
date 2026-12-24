// What to tell the user about a failed request (errors come from apiFetch in api/client.js).

// The Retry-After header as seconds; null when missing or in its other form, a date, which the backend doesn't send.
export function retryAfterSeconds(header) {
  return /^\d+$/.test(header ?? "") && Number(header) > 0 ? Number(header) : null;
}

// Rounded up: trying earlier would only be refused again.
function waitText(seconds) {
  const [size, unit] = seconds < 60 ? [1, "second"] : seconds < 3600 ? [60, "minute"] : [3600, "hour"];
  const count = Math.ceil(seconds / size);
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

// null when the error isn't a rate limit. Other limits (PHONE_LIMIT_REACHED) have their own message.
export function rateLimitText(err) {
  if (err?.status !== 429 || (err.code && err.code !== "RATE_LIMITED")) return null;
  return `Too many requests. ${err.retryAfter ? `Try again in ${waitText(err.retryAfter)}` : "Wait a minute and try again"}.`;
}

// The backend's own message when it sent one, otherwise `fallback` (never "API error: 500" or the
// browser's network error text). Errors the app throws itself (no "API error" prefix) keep their message.
export function errorText(err, fallback) {
  if (err?.network) return `${fallback} Check your connection and try again.`;
  const limited = rateLimitText(err);
  if (limited) return limited;
  const message = err?.message;
  return message && !message.startsWith("API error") ? message : fallback;
}

// For a page or list that failed to load: its own message, unless waiting would help.
export function loadError(err, fallback) {
  return rateLimitText(err) ?? fallback;
}

export function brandProblem(err, name, fallback) {
  if (err?.code === "BRAND_EXISTS") return `There is already a brand called ${name}.`;
  if (err?.code === "BRAND_IN_USE") return `${name} still has phones. Move or delete them first.`;
  return errorText(err, fallback);
}
