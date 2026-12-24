import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getUnreadCount } from "../api/notifications";
import { useAuth } from "./useAuth";
import { UnreadContext } from "./useUnread";

const RECHECK_MS = 60 * 1000;

// Counted after signing in and when the user comes back to the tab, not on a timer.
export function UnreadProvider({ children }) {
  const userId = useAuth().currentUser?.id ?? null;
  // Whose count it is, so one user's number is never shown to the next.
  const [state, setState] = useState({ userId: null, count: 0 });
  // Only the latest request or change counts: an answer from before it is out of date.
  const latest = useRef(0);
  const checkedAt = useRef(0);

  const refreshUnread = useCallback(() => {
    if (!userId) return;
    const request = ++latest.current;
    checkedAt.current = Date.now();

    getUnreadCount().then(
      (count) => {
        if (request === latest.current) setState({ userId, count });
      },
      // Not worth a message: the badge keeps what it showed.
      (err) => console.error("Could not count notifications:", err),
    );
  }, [userId]);

  // update: a number, or a function of the current one.
  const setUnread = useCallback((update) => {
    latest.current += 1;
    setState((prev) => {
      const current = prev.userId === userId ? prev.count : 0;
      return { userId, count: Math.max(0, typeof update === "function" ? update(current) : update) };
    });
  }, [userId]);

  useEffect(() => {
    refreshUnread();

    function recheck() {
      if (document.visibilityState === "visible" && Date.now() - checkedAt.current > RECHECK_MS) refreshUnread();
    }

    document.addEventListener("visibilitychange", recheck);
    return () => {
      document.removeEventListener("visibilitychange", recheck);
      latest.current += 1; // signed out, or someone else: drop the answer on its way
    };
  }, [refreshUnread]);

  const unread = userId && state.userId === userId ? state.count : 0;
  const value = useMemo(() => ({ unread, setUnread, refreshUnread }), [unread, setUnread, refreshUnread]);

  return <UnreadContext.Provider value={value}>{children}</UnreadContext.Provider>;
}
