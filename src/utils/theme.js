// Colour theme: "auto" follows the system, "light" and "dark" are stored in <html data-theme>.
// index.html applies the stored choice before first paint, so a reload doesn't flash.
const STORAGE_KEY = "theme";
const THEME_EVENT = "theme-change";

export const THEMES = ["auto", "light", "dark"];

export function getTheme() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return THEMES.includes(stored) ? stored : "auto";
  } catch {
    return "auto";
  }
}

export function setTheme(theme) {
  try {
    if (theme === "auto") {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, theme);
    }
  } catch {
    // private mode: the choice lasts until the page is reloaded
  }

  applyTheme(theme);
  window.dispatchEvent(new Event(THEME_EVENT));
}

function applyTheme(theme) {
  if (theme === "auto") {
    delete document.documentElement.dataset.theme;
  } else {
    document.documentElement.dataset.theme = theme;
  }
}

// THEME_EVENT covers this tab; the storage event a choice made in another tab (key null: storage cleared).
export function subscribeTheme(listener) {
  function onStorage(event) {
    if (event.key !== null && event.key !== STORAGE_KEY) return;
    applyTheme(getTheme());
    listener();
  }

  window.addEventListener(THEME_EVENT, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(THEME_EVENT, listener);
    window.removeEventListener("storage", onStorage);
  };
}
