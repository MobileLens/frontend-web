import { createContext, useContext } from "react";

export const AuthContext = createContext({
  currentUser: null,
  signedIn: false,
  loading: false,
  sessionError: null,
  isStaff: false,
  isAdmin: false,
  refreshUser: async () => {},
  retrySession: () => {},
});

// { currentUser, signedIn, loading, sessionError, isStaff, isAdmin, refreshUser, retrySession }
// signedIn: a token is stored (the user may still be loading). loading: a token is stored and its user isn't known yet. sessionError: the session couldn't be loaded.
export function useAuth() {
  return useContext(AuthContext);
}
