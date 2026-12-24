import { createContext, useContext } from "react";

export const UnreadContext = createContext({ unread: 0, setUnread: () => {}, refreshUnread: () => {} });

// The number of unread notifications, shared by the navbar's badge and the notifications page.
export function useUnread() {
  return useContext(UnreadContext);
}
