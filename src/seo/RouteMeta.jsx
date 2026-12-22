import { useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";
import { routeMeta, SITE_URL } from "./meta";
import { applyMeta } from "./useDocumentMeta";

// Describes the page from its address alone; pages with data refine it (useDocumentMeta). A layout
// effect, so it always runs before theirs.
function RouteMeta() {
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    // A prerendered file already describes its own address better than the address can.
    if (document.querySelector('link[rel="canonical"]')?.href === SITE_URL + pathname) return;
    applyMeta(routeMeta(pathname));
  }, [pathname]);

  return null;
}

export default RouteMeta;
