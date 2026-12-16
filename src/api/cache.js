import { AUTH_EVENT, TOKEN_KEY } from "../utils/auth";

// In-memory cache of read requests, so going back to a page is instant and hovering a link can
// load its data ahead. Any write through apiFetch empties it (see client.js).
const TTL_MS = 60 * 1000;
const entries = new Map();

export function peekCache(key) {
  const entry = entries.get(key);
  return entry && "value" in entry && Date.now() - entry.at < TTL_MS ? entry.value : undefined;
}

// Concurrent calls for one key share a request. `fresh` skips a stored value (and a request in flight).
// A reply is only stored while its request is still the key's latest: one that was started before
// a write emptied the cache (or before a fresher request) holds data from before, so it isn't kept.
export function cached(key, load, { fresh = false } = {}) {
  if (!fresh) {
    const value = peekCache(key);
    if (value !== undefined) return Promise.resolve(value);

    const pending = entries.get(key)?.promise;
    if (pending) return pending;
  }

  const entry = {};
  entry.promise = load().then(
    (value) => {
      if (entries.get(key) === entry) entries.set(key, { value, at: Date.now() });
      return value;
    },
    (error) => {
      if (entries.get(key) === entry) entries.delete(key);
      throw error;
    },
  );
  entries.set(key, entry);

  return entry.promise;
}

export function invalidateCache(key) {
  entries.delete(key);
}

export function clearCache() {
  entries.clear();
}

// Favourites belong to the signed-in user, here or in another tab.
window.addEventListener(AUTH_EVENT, clearCache);
window.addEventListener("storage", (event) => {
  if (event.key === null || event.key === TOKEN_KEY) clearCache();
});
