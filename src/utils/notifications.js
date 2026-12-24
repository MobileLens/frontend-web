// The texts of notifications and the state of their list. The backend sends only a type and its data.

const ROLE_NAMES = { user: "User", reviewer: "Reviewer", moderator: "Moderator", admin: "Administrator" };

const text = (value) => (typeof value === "string" ? value : "");

function cameraText(status, phone) {
  const subject = phone ? `Your camera in ${phone}` : "Your camera submission";
  if (status === "approved") return `${subject} was approved.`;
  if (status === "rejected") return `${subject} was rejected.`;
  return `The status of ${subject.replace("Your", "your")} changed.`;
}

function reviewText(status, review) {
  if (status === "published") return `Your ${review} was published.`;
  if (status === "draft") return `Your ${review} was returned to drafts.`;
  if (status === "hidden") return `Your ${review} was hidden by a moderator.`;
  return `The status of your ${review} changed.`;
}

// Decisions about several photos of a phone come as one notification with their count.
function photoText(status, count, phone) {
  const from = phone ? ` from ${phone}` : ""; // taken with the phone, not of it
  const subject = count > 1 ? `${count} of your photos${from} were` : `Your photo${from} was`;
  return status === "verified" ? `${subject} approved.` : `${subject} deleted by a moderator.`;
}

function commentText(author, count, review) {
  if (count > 1) return `${count} new comments on your ${review}${author && `, the latest by ${author}`}.`;
  return `${author || "Someone"} commented on your ${review}.`;
}

// { text, reason, link }. `phone` and `review` are null when gone, so there is nothing to open then.
export function notificationView({ type, payload, phone, review }) {
  const data = payload ?? {};
  const count = Number.isInteger(data.count) ? data.count : 1;
  const phoneName = phone ? [phone.brandName, phone.modelName].filter(Boolean).join(" ") : "";
  const reviewName = review ? `review “${review.title}”` : "review";
  const phoneLink = phone ? `/phone/${phone.id}` : null;
  const reviewLink = review ? `/review/${review.id}` : null;
  const view = (message, link = null) => ({ text: message, reason: text(data.reason), link });

  switch (type) {
    case "camera_reviewed": return view(cameraText(data.status, phoneName), phoneLink);
    case "photo_reviewed": return view(photoText(data.status, count, phoneName), phoneLink);
    case "review_status": return view(reviewText(data.status, reviewName), reviewLink);
    case "review_comment": return view(commentText(text(data.authorName), count, reviewName), reviewLink);
    case "promotion_offer":
      return view("You are invited to become a reviewer. Accept or decline it in your account.", "/account");
    case "promotion_decision":
      return view(`Your reviewer invitation was ${data.decision === "accepted" ? "accepted" : "declined"}.`, "/admin_panel?tab=users");
    case "role_changed": {
      const role = ROLE_NAMES[data.newRole];
      return view(role ? `Your role is now ${role}.` : "Your role has changed.");
    }
    // A type added later: shown all the same, or the badge would count something the list doesn't have.
    default: return view("New notification.");
  }
}

export function badgeText(unread) {
  if (!unread) return "";
  return unread > 99 ? "99+" : String(unread);
}

export const NO_NOTIFICATIONS = { items: [], nextPage: 1, hasMore: false };

// Page 1 replaces the list, a later one adds to it. The API sends no total, so a full page means there may be
// more. One that arrived meanwhile pushes the others down, so the next page can repeat a row.
export function addNotifications(state, { data, page, limit }) {
  const base = page === 1 ? [] : state.items;
  const known = new Set(base.map((item) => item.id));
  return {
    items: [...base, ...data.filter((item) => !known.has(item.id))],
    nextPage: page + 1,
    hasMore: data.length >= limit,
  };
}

// Without an id: all of them.
export function markRead(items, id) {
  return items.map((item) => (id === undefined || item.id === id ? { ...item, read: true } : item));
}
