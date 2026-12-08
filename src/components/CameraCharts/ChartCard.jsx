import { useId, useState } from "react";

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

// A chart folded down to its title, as in the Android app; it remembers being opened.
export default function ChartCard({ id, icon, title, explanation, children }) {
  const [open, setOpen] = useState(() => readOpen(id));
  const bodyId = useId();

  function toggle() {
    writeOpen(id, !open);
    setOpen(!open);
  }

  return (
    <section className={`chart-card ${open ? "is-open" : ""}`}>
      <h3 className="chart-card-heading">
        <button type="button" className="chart-card-toggle" aria-expanded={open} aria-controls={bodyId} onClick={toggle}>
          <Icon name={icon} className="chart-card-icon" />
          <span className="chart-card-title">{title}</span>
          <Icon name="chevronDown" className="chart-card-chevron" />
        </button>
      </h3>
      {open && (
        <div id={bodyId} className="chart-card-body">
          {explanation && <p className="chart-card-explanation">{explanation}</p>}
          {children}
        </div>
      )}
    </section>
  );
}
