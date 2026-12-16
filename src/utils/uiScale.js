// Interface scale: multiplies the root font size (and the few px widths) through --ui-scale on <html>.
// index.html applies the stored choice before first paint, like the theme.
const STORAGE_KEY = "uiScale";
const SCALE_EVENT = "ui-scale-change";

export const UI_SCALES = [1, 1.15, 1.3, 1.5];

export function getUiScale() {
  try {
    const stored = Number(localStorage.getItem(STORAGE_KEY));
    return UI_SCALES.includes(stored) ? stored : 1;
  } catch {
    return 1;
  }
}

export function setUiScale(scale) {
  try {
    if (scale === 1) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, String(scale));
    }
  } catch {
    // private mode: the choice lasts until the page is reloaded
  }

  applyUiScale(scale);
  window.dispatchEvent(new Event(SCALE_EVENT));
}

function applyUiScale(scale) {
  if (scale === 1) {
    document.documentElement.style.removeProperty("--ui-scale");
  } else {
    document.documentElement.style.setProperty("--ui-scale", String(scale));
  }
}

// SCALE_EVENT covers this tab; the storage event a choice made in another tab (key null: storage cleared).
export function subscribeUiScale(listener) {
  function onStorage(event) {
    if (event.key !== null && event.key !== STORAGE_KEY) return;
    applyUiScale(getUiScale());
    listener();
  }

  window.addEventListener(SCALE_EVENT, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(SCALE_EVENT, listener);
    window.removeEventListener("storage", onStorage);
  };
}
