const STORAGE_KEY = "comparePhones";
const ACTIVE_KEY = "comparePhonesActiveAt";
const COMPARE_EVENT = "compare-change";

export const MAX_COMPARE_PHONES = 4;

// A list left alone this long (not changed, comparison page not opened) is forgotten.
const EXPIRE_AFTER_MS = 24 * 60 * 60 * 1000;

// Marks the list as in use now, so it doesn't expire.
export function touchComparePhones() {
  try {
    localStorage.setItem(ACTIVE_KEY, String(Date.now()));
  } catch {
    // storage blocked: nothing to expire either
  }
}

// Drops the list once it has gone unused for EXPIRE_AFTER_MS. A list stored before the
// timestamp existed starts its clock now instead of vanishing at once.
function expireIfStale() {
  try {
    if (localStorage.getItem(STORAGE_KEY) == null) return;
    const activeAt = Number(localStorage.getItem(ACTIVE_KEY));
    if (!activeAt) {
      touchComparePhones();
    } else if (Date.now() - activeAt > EXPIRE_AFTER_MS) {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(ACTIVE_KEY);
    }
  } catch {
    // storage blocked
  }
}

function save(phones) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(phones));
    touchComparePhones();
  } catch (error) {
    console.error("Could not store compare phones:", error);
  }
  window.dispatchEvent(new Event(COMPARE_EVENT));
}

// For useCompareList: the list changed in this tab or another one.
export function subscribeCompare(listener) {
  window.addEventListener(COMPARE_EVENT, listener);
  window.addEventListener("storage", listener);

  return () => {
    window.removeEventListener(COMPARE_EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}

// The stored text of the list: it only changes when the list does, so React can compare it.
// Storage blocked by the browser throws: an empty list then, not a crashed page.
export function getCompareSnapshot() {
  expireIfStale();
  try {
    return localStorage.getItem(STORAGE_KEY) || "[]";
  } catch {
    return "[]";
  }
}

// The list from a snapshot; anything but a list of phones (a hand edit, an old format) is empty.
export function parseCompareSnapshot(snapshot) {
  try {
    const phones = JSON.parse(snapshot);
    return Array.isArray(phones) ? phones.filter((phone) => phone && phone.id != null) : [];
  } catch (error) {
    console.error("Could not read compare phones:", error);
    return [];
  }
}

export function getComparePhones() {
  return parseCompareSnapshot(getCompareSnapshot());
}

export function addPhoneToCompare(phone) {
  const phones = getComparePhones();

  if (phones.length >= MAX_COMPARE_PHONES) {
    return {
      success: false,
      reason: "limit",
      phones,
    };
  }

  if (phones.some((item) => item.id === phone.id)) {
    return {
      success: false,
      reason: "already-added",
      phones,
    };
  }

  const updatedPhones = [...phones, phone];

  save(updatedPhones);

  return {
    success: true,
    phones: updatedPhones,
  };
}

export function removePhoneFromCompare(phoneId) {
  const phones = getComparePhones();

  const updatedPhones = phones.filter(
    (phone) => phone.id !== phoneId
  );

  save(updatedPhones);

  return updatedPhones;
}

// Puts back a list saved before a removal (Undo).
export function restoreComparePhones(phones) {
  save(phones.slice(0, MAX_COMPARE_PHONES));
}

// Drops the phones that were asked for but not found (deleted from the catalogue since they
// were added), so they can't get stuck in the list. Returns the dropped ones.
export function forgetMissingComparePhones(askedIds, foundIds) {
  const asked = new Set(askedIds.map(String));
  const found = new Set(foundIds.map(String));
  const phones = getComparePhones();
  const missing = phones.filter((phone) => asked.has(String(phone.id)) && !found.has(String(phone.id)));

  if (missing.length > 0) save(phones.filter((phone) => !missing.includes(phone)));
  return missing;
}

export function clearComparePhones() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(ACTIVE_KEY);
  } catch {
    // nothing stored
  }
  window.dispatchEvent(new Event(COMPARE_EVENT));
}