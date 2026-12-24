// Rules of the panel's lists that are loaded a page at a time.

const QUERY_MAX = 100; // a longer search text is refused

// Handling rows (here or by someone else) may have emptied the page: then the last one there is.
export async function loadPageOrLast(load, page, limit) {
  const result = await load(page, limit);
  if (result.data.length > 0 || page === 1) return result;
  return load(Math.max(1, Math.ceil(result.total / limit)), limit);
}

export function withoutRow(page, id) {
  if (!page?.data.some((row) => row.id === id)) return page;
  return { ...page, data: page.data.filter((row) => row.id !== id), total: page.total - 1 };
}

// Every answer signs the photos' links anew; a changed address would make the browser download them again.
export function keepPreviews(shown, loaded) {
  if (!shown) return loaded;
  const known = new Map(shown.data.map((row) => [row.id, row]));
  return {
    ...loaded,
    data: loaded.data.map((row) => {
      const old = known.get(row.id);
      return old ? { ...row, url: old.url, thumbUrl: old.thumbUrl } : row;
    }),
  };
}

export function usersQuery({ page, limit, q = "", role = "", showDeleted = false }) {
  const query = new URLSearchParams({ page: String(page), limit: String(limit) });
  const text = q.trim().slice(0, QUERY_MAX);
  if (text) query.set("q", text);
  if (role) query.set("role", role);
  if (!showDeleted) query.set("deleted", "0");
  return query.toString();
}
