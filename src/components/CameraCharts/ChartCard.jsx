import { useId, useState, useSyncExternalStore } from "react";

import Icon from "../Icon/Icon";
import "./CameraCharts.css";

const STORAGE_PREFIX = "chartOpen:";

function readOpen(id) {
  try {
    return localStorage.getItem(STORAGE_PREFIX + id) === "1";
  } catch {
    return false;
  }
}

function writeOpen(id, open) {
  try {
    if (open) localStorage.setItem(STORAGE_PREFIX + id, "1");
    else localStorage.removeItem(STORAGE_PREFIX + id);
  } catch {
    // Private mode: the chart just opens folded next time.
  }
}

// Whether a media query matches; false without one.
function useMediaQuery(query) {
  return useSyncExternalStore(
    (onChange) => {
      if (!query) return () => {};
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => (query ? window.matchMedia(query).matches : false),
    () => false,
  );
}

// A chart folded down to its title, as in the Android app; it remembers being opened. With
// alwaysOpenWhen (a media query) it stays open, without the fold, while the query matches: where
// the page has room to show it beside the figures it draws.
export default function ChartCard({ id, icon, title, explanation, alwaysOpenWhen, children }) {
  const [open, setOpen] = useState(() => readOpen(id));
  const pinned = useMediaQuery(alwaysOpenWhen);
  const shown = pinned || open;
  const bodyId = useId();

  function toggle() {
    writeOpen(id, !open);
    setOpen(!open);
  }

  return (
    <section className={`chart-card ${shown ? "is-open" : ""} ${pinned ? "is-pinned" : ""}`}>
      <h3 className="chart-card-heading">
        {pinned ? (
          <span className="chart-card-toggle">
            <Icon name={icon} className="chart-card-icon" />
            <span className="chart-card-title">{title}</span>
          </span>
        ) : (
          <button type="button" className="chart-card-toggle" aria-expanded={open} aria-controls={bodyId} onClick={toggle}>
            <Icon name={icon} className="chart-card-icon" />
            <span className="chart-card-title">{title}</span>
            <Icon name="chevronDown" className="chart-card-chevron" />
          </button>
        )}
      </h3>
      {shown && (
        <div id={bodyId} className="chart-card-body">
          {explanation && <p className="chart-card-explanation">{explanation}</p>}
          {children}
        </div>
      )}
    </section>
  );
}
