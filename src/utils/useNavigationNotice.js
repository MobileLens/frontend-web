import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

// The message a page was opened with (navigate's state.notice). Shown once: a reload doesn't bring it back.
export function useNavigationNotice() {
  const location = useLocation();
  const navigate = useNavigate();
  const [notice, setNotice] = useState(location.state?.notice || "");

  useEffect(() => {
    if (location.state?.notice) navigate(location.pathname, { replace: true, state: null });
  }, [location.state, location.pathname, navigate]);

  return [notice, setNotice];
}
