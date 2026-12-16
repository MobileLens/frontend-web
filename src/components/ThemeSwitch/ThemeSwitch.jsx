import { useSyncExternalStore } from "react";
import Icon from "../Icon/Icon";
import { THEMES, getTheme, setTheme, subscribeTheme } from "../../utils/theme";
import "./ThemeSwitch.css";

const LABELS = { auto: "Auto", light: "Light", dark: "Dark" };
const ICONS = { auto: "monitor", light: "sun", dark: "moon" };
const NEXT_KEYS = ["ArrowRight", "ArrowDown"];
const PREVIOUS_KEYS = ["ArrowLeft", "ArrowUp"];

// A row of buttons that works as a radio group: one Tab stop (the chosen option), and the arrow
// keys move to the next or previous option and choose it, wrapping at the ends.
export function SegmentedSwitch({ label, options, value, onChange, renderOption }) {
  function handleKeyDown(event) {
    const step = NEXT_KEYS.includes(event.key) ? 1 : PREVIOUS_KEYS.includes(event.key) ? -1 : 0;
    if (!step) return;
    event.preventDefault();

    const current = Math.max(0, options.indexOf(value));
    const next = (current + step + options.length) % options.length;
    onChange(options[next]);
    event.currentTarget.querySelectorAll('[role="radio"]')[next]?.focus();
  }

  return (
    <div className="segmented-switch" role="radiogroup" aria-label={label} onKeyDown={handleKeyDown}>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={value === option}
          tabIndex={value === option ? 0 : -1}
          className={value === option ? "is-active" : ""}
          onClick={() => onChange(option)}
        >
          {renderOption(option)}
        </button>
      ))}
    </div>
  );
}

// Auto / Light / Dark, in the footer.
export default function ThemeSwitch() {
  const theme = useSyncExternalStore(subscribeTheme, getTheme);

  return (
    <SegmentedSwitch
      label="Colour theme"
      options={THEMES}
      value={theme}
      onChange={setTheme}
      renderOption={(option) => (
        <>
          <Icon name={ICONS[option]} />
          {LABELS[option]}
        </>
      )}
    />
  );
}
