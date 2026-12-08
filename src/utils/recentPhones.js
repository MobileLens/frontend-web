// Phones opened recently in this browser, newest first: the "Recently viewed" tab of the compare
// picker. Only what a list row needs is kept.
const STORAGE_KEY = "recentPhones";
const MAX_RECENT = 12;

export function getRecentPhones() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

export function recordRecentPhone(phone) {
  if (!phone?.id) return;
  const entry = {
    id: phone.id,
    modelName: phone.modelName,
    brandName: phone.brandName,
    imageUrl: phone.imageUrl,
    imageThumbUrl: phone.imageThumbUrl,
  };

  try {
    const rest = getRecentPhones().filter((item) => item.id !== phone.id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify([entry, ...rest].slice(0, MAX_RECENT)));
  } catch {
    // Storage full or blocked: the list just isn't updated.
  }
}
