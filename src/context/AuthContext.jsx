import { useCallback, useEffect, useReducer, useState } from "react";
import { getSession } from "../api/account";
import { AUTH_EVENT, TOKEN_KEY, getToken, removeToken } from "../utils/auth";
import { AuthContext } from "./useAuth";

const STAFF_ROLES = ["moderator", "admin"];
const NO_SESSION = { token: null, user: null, error: null };

export function AuthProvider({ children }) {
  // The stored token, and the session loaded for it. `session.token` says which token
  // `session.user` / `session.error` belong to, so a reply for an older token is never shown as current.
  const [token, setToken] = useState(getToken);
  const [session, setSession] = useState(NO_SESSION);
  const [attempt, retry] = useReducer((count) => count + 1, 0);

  // Signing in or out here (AUTH_EVENT) or in another tab (storage).
  useEffect(() => {
    function sync(event) {
      if (event.type === "storage" && event.key !== null && event.key !== TOKEN_KEY) return;

      const next = getToken();
      setToken(next);
      if (!next) setSession(NO_SESSION);
    }

    window.addEventListener(AUTH_EVENT, sync);
    window.addEventListener("storage", sync);

    return () => {
      window.removeEventListener(AUTH_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    if (!token) return undefined;
    let ignore = false;

    getSession().then(
      (data) => {
        if (ignore) return;

        if (data?.user) {
          setSession({ token, user: data.user, error: null });
        } else {
          // the server no longer knows this token
          removeToken();
        }
      },
      (error) => {
        console.error("Could not load session:", error);
        if (!ignore) setSession((prev) => ({ token, user: prev.user, error }));
      },
    );

    return () => {
      ignore = true;
    };
  }, [token, attempt]);

  // Loads the user again after a change to the account; resolves once it is shown. Never throws.
  const refreshUser = useCallback(async () => {
    const sent = getToken();
    if (!sent) return;

    try {
      const data = await getSession();
      if (getToken() !== sent) return;

      if (data?.user) {
        setSession({ token: sent, user: data.user, error: null });
      } else {
        removeToken();
      }
    } catch (error) {
      console.error("Could not load session:", error);
    }
  }, []);

  const retrySession = useCallback(() => {
    setSession((prev) => ({ ...prev, token: null, error: null }));
    retry();
  }, []);

  // While a new token loads (e.g. after a password change) the user it replaced stays shown.
  const currentUser = token ? session.user : null;
  const loading = Boolean(token) && session.token !== token && !session.user;
  const sessionError = token && session.token === token && !session.user ? session.error : null;

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        signedIn: Boolean(token),
        loading,
        sessionError,
        isStaff: STAFF_ROLES.includes(currentUser?.role),
        isAdmin: currentUser?.role === "admin",
        refreshUser,
        retrySession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
