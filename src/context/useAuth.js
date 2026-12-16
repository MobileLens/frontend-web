import { createContext, useContext } from "react";

export const AuthContext = createContext({
  currentUser: null,
  loading: false,
  sessionError: null,
  isStaff: false,
  isAdmin: false,
  refreshUser: async () => {},
  retrySession: () => {},
});

// { currentUser, loading, sessionError, isStaff, isAdmin, refreshUser, retrySession }
// loading: a token is stored and its user isn't known yet. sessionError: the session couldn't be loaded.
export function useAuth() {
  return useContext(AuthContext);
}
