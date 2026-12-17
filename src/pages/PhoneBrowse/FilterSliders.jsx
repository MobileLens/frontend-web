import { useId } from "react";
import { stopRange, stopRangeValues } from "../../utils/catalogueFilter";

// The Android app's filter sliders (CatalogueFilterControls.kt) on the web: one position per stop,
// the value named in the header. Built from native range inputs, so keys and screen readers work.

// Past this many stops the tick marks would run together
const MAX_TICKS = 24;

const percent = (index, count) => (count > 1 ? (index / (count - 1)) * 100 : 0);

function SliderHeader({ id, title, valueText, active }) {
  return (
    <div className="fs-header">
      <span className="fs-title" id={id}>{title}</span>
      <span className={`fs-value ${active ? "is-active" : ""}`}>{valueText}</span>
    </div>
  );
}

function Rail({ count, from, to }) {
  return (
    <span className="fs-rail" aria-hidden="true">
      {from != null && <span className="fs-fill" style={{ left: `${percent(from, count)}%`, right: `${100 - percent(to, count)}%` }} />}
      {count <= MAX_TICKS && Array.from({ length: count }, (_, index) => (
        <span
          key={index}
          className={`fs-tick ${from != null && index >= from && index <= to ? "is-in" : ""}`}
          style={{ left: `${percent(index, count)}%` }}
        />
      ))}
    </span>
  );
}

// Each label under its stop; the end ones kept inside the slider.
function StopLabels({ labels }) {
  return (
    <div className="fs-labels" aria-hidden="true">
      {labels.map((label, index) => (
        <span key={index} style={{ left: `${percent(index, labels.length)}%` }}>{label}</span>
      ))}
    </div>
  );
}

/**
 * A minimum on a scale that starts at "Any": stop 0 takes the condition off. The stops from the
 * handle on are what's allowed, so that side fills.
 */
export function StopSlider({ title, labels, selected, valueText, onSelect }) {
  const id = useId();
  const count = labels.length;
  if (count < 2) return null;

  return (
    <div className="fs">
      <SliderHeader id={id} title={title} valueText={valueText} active={selected > 0} />
      <div className="fs-control">
        <Rail count={count} from={selected > 0 ? selected : null} to={count - 1} />
        <input
          type="range"
          min={0}
          max={count - 1}
          step={1}
          value={selected}
          aria-labelledby={id}
          aria-valuetext={valueText}
          onChange={(event) => onSelect(Number(event.target.value))}
        />
      </div>
      <StopLabels labels={labels} />
    </div>
  );
}

/**
 * A range over `stops`. A handle at either end leaves that side open (null); with both open
 * nothing is filtered, so the track doesn't fill.
 */
export function StopRangeSlider({ title, stops, start, end, valueText, startLabel, endLabel, onChange }) {
  const id = useId();
  const count = stops.length;
  if (count < 2) return null;

  const [low, high] = stopRange(stops, start, end);
  const active = start != null || end != null;
  // Both handles on one stop: the one that can still move away from the end it's near goes on top
  const lowOnTop = low === high && low > (count - 1) / 2;

  function change(first, last) {
    if (first === low && last === high) return;
    const [nextStart, nextEnd] = stopRangeValues(stops, first, last);
    onChange(nextStart, nextEnd);
  }

  return (
    <div className="fs" role="group" aria-labelledby={id}>
      <SliderHeader id={id} title={title} valueText={valueText} active={active} />
      <div className="fs-control fs-control-range">
        <Rail count={count} from={active ? low : null} to={high} />
        <input
          type="range"
          className={lowOnTop ? "is-top" : ""}
          min={0}
          max={count - 1}
          step={1}
          value={low}
          aria-label={`${title}, from`}
          aria-valuetext={start == null ? `${startLabel} (any)` : valueText}
          onChange={(event) => change(Math.min(Number(event.target.value), high), high)}
        />
        <input
          type="range"
          min={0}
          max={count - 1}
          step={1}
          value={high}
          aria-label={`${title}, to`}
          aria-valuetext={end == null ? `${endLabel} (any)` : valueText}
          onChange={(event) => change(low, Math.max(Number(event.target.value), low))}
        />
      </div>
      <StopLabels labels={[startLabel, endLabel]} />
    </div>
  );
}
