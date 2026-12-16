import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { formatDate as formatDateOrNull, formatDateTime as formatDateTimeOrNull } from "../../utils/format";

export const ROLES = ["user", "reviewer", "moderator", "admin"];

export const ROLE_LABELS = {
  user: "User",
  reviewer: "Reviewer",
  moderator: "Moderator",
  admin: "Admin",
};

// Table cells want a dash, not an empty cell, for a missing or invalid date.
export function formatDate(value) {
  return formatDateOrNull(value) ?? "—";
}

export function formatDateTime(value) {
  return formatDateTimeOrNull(value) ?? "—";
}

// "Verified" plus the verification date once the backend sends one (verifiedAt).
export function verifiedText(phone) {
  return phone.verifiedAt ? `Verified ${formatDate(phone.verifiedAt)}` : "Verified";
}

export function phoneName(phone) {
  return phone ? [phone.brandName, phone.modelName].filter(Boolean).join(" ") : "Unknown phone";
}

// The backend's message when it sent one, otherwise the fallback.
export { errorText } from "../../api/client";

/**
 * Loads `load()` on mount and again after reload() or when `load` changes. Data stays on screen
 * while reloading: `loading` is the first load only, `reloading` any later one still running.
 * `load` must be stable (a module-level function or useCallback).
 */
export function useAdminData(load) {
  const [version, reload] = useReducer((count) => count + 1, 0);
  // `settled` names the load and version the data/error belong to, so `reloading` is derived.
  const [state, setState] = useState({ data: null, error: null, loading: true, settled: null });

  useEffect(() => {
    let ignore = false;
    const settled = { load, version };

    load().then(
      (data) => {
        if (!ignore) setState({ data, error: null, loading: false, settled });
      },
      (error) => {
        console.error(error);
        if (!ignore) setState((prev) => ({ ...prev, error, loading: false, settled }));
      },
    );

    return () => {
      ignore = true;
    };
  }, [load, version]);

  const setData = useCallback((update) => {
    setState((prev) => ({
      ...prev,
      data: typeof update === "function" ? update(prev.data) : update,
    }));
  }, []);

  const { data, error, loading, settled } = state;
  const reloading = !loading && (settled?.load !== load || settled?.version !== version);

  return { data, error, loading, reloading, reload, setData };
}

/**
 * Ids with a request in flight, so each row stays disabled until its own request ends
 * (one shared busy id let a second action re-enable the first row's buttons too early).
 * run(id, fn) ignores a second call for an id that is still busy.
 */
export function useBusyIds() {
  const [busy, setBusy] = useState(() => new Set());
  // The state lags a render behind; the ref stops a fast double click.
  const running = useRef(new Set());

  const run = useCallback(async (id, fn) => {
    if (running.current.has(id)) return undefined;
    running.current.add(id);
    setBusy((prev) => new Set(prev).add(id));

    try {
      return await fn();
    } finally {
      running.current.delete(id);
      setBusy((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }, []);

  const isBusy = useCallback((id) => busy.has(id), [busy]);

  return { isBusy, run };
}
