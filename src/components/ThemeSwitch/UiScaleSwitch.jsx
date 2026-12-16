import { useSyncExternalStore } from "react";
import { UI_SCALES, getUiScale, setUiScale, subscribeUiScale } from "../../utils/uiScale";
import { SegmentedSwitch } from "./ThemeSwitch";

// 100 % / 115 % / 130 % / 150 %, next to the theme in the footer.
export default function UiScaleSwitch() {
  const scale = useSyncExternalStore(subscribeUiScale, getUiScale);

  return (
    <SegmentedSwitch
      label="Interface size"
      options={UI_SCALES}
      value={scale}
      onChange={setUiScale}
      renderOption={(option) => `${Math.round(option * 100)}%`}
    />
  );
}
