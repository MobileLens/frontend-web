import { useState } from "react";

import { buildSensorScale } from "../../utils/cameraCharts";
import { useElementWidth } from "../../utils/useElementWidth";

const STAGE_HEIGHT = 180;
const PAD = 12;
const mm = (value) => String(Number(value.toFixed(1)));

function framingNote(framing) {
  if (framing.kind === "unknown") return " · focal length unknown";
  if (framing.kind === "crop") return ` · ${mm(framing.factor)}× crop`;
  return "";
}

/**
 * Sensors drawn to scale in millimetres, anchored bottom-left so area differences stand out, with
 * the 1"-type sensor as a dashed reference. inputs: [{ key, label, camera, seriesIndex, selected }].
 * multiSeries colours each box by its phone; otherwise the selected lens is emphasised.
 * With sameFramingOption a switch shows every lens framed like the longest one (framingCameras).
 */
export default function SensorScale({ inputs, multiSeries = false, reference = true, sameFramingOption = false, framingCameras }) {
  const [frameRef, width] = useElementWidth();
  const [sameFraming, setSameFraming] = useState(false);

  const framed = sameFramingOption && sameFraming;
  const diagram = buildSensorScale(inputs, { reference, sameFraming: framed, framingCameras });
  if (diagram.boxes.length === 0) return null;

  const maxWidth = Math.max(...diagram.boxes.map((box) => box.width), diagram.reference?.width ?? 0, 1);
  const maxHeight = Math.max(...diagram.boxes.map((box) => box.height), diagram.reference?.height ?? 0, 1);
  const pxPerMm = width ? Math.min((width - PAD * 2) / maxWidth, (STAGE_HEIGHT - PAD * 2) / maxHeight) : 0;
  const originX = (width - maxWidth * pxPerMm) / 2;
  const bottom = STAGE_HEIGHT - PAD;

  const colorClass = (box) => (multiSeries ? `series-${(box.seriesIndex % 4) + 1}` : box.selected ? "is-primary" : "is-muted");
  const rect = (w, h) => ({ x: originX, y: bottom - h * pxPerMm, width: w * pxPerMm, height: h * pxPerMm, rx: 4 });

  return (
    <div className="sensor-scale">
      {sameFramingOption && (
        <div className="chart-switch" role="radiogroup" aria-label="Size comparison view">
          {[[false, "Whole sensor"], [true, "Same framing"]].map(([value, label]) => (
            <button
              key={label}
              type="button"
              role="radio"
              aria-checked={sameFraming === value}
              className={`chart-switch-option ${sameFraming === value ? "is-active" : ""}`}
              onClick={() => setSameFraming(value)}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {framed && (
        <p className="chart-card-explanation">
          Each lens as if it had taken the same picture as the longest one: a wider lens only uses the part of its
          sensor drawn solid; the dotted outline is the whole sensor.
        </p>
      )}

      <div ref={frameRef} className="chart-frame chart-stage">
        {width > 0 && (
          <svg width={width} height={STAGE_HEIGHT} className="chart-svg" role="img" aria-label="Sensor sizes to scale">
            {diagram.reference && (
              <rect className="sensor-reference" {...rect(diagram.reference.width, diagram.reference.height)} />
            )}
            {diagram.boxes.filter((box) => box.framing.kind === "crop").map((box) => (
              <rect key={`whole-${box.key}`} className={`sensor-whole ${colorClass(box)}`} {...rect(box.width, box.height)} />
            ))}
            {diagram.boxes.map((box) => (
              <rect
                key={box.key}
                className={`sensor-box ${colorClass(box)} ${box.selected ? "is-selected" : ""}`}
                {...rect(box.usedWidth, box.usedHeight)}
              />
            ))}
          </svg>
        )}
      </div>

      <ul className="chart-legend">
        {diagram.boxes.map((box) => (
          <li key={box.key} className={box.selected && !multiSeries ? "is-selected" : ""}>
            <span className={`chart-dot ${colorClass(box)}`} aria-hidden="true" />
            {box.label}{framingNote(box.framing)} ({mm(box.usedWidth)} × {mm(box.usedHeight)} mm)
          </li>
        ))}
        {diagram.reference && (
          <li>
            <span className="chart-dot is-reference" aria-hidden="true" />
            1" reference ({mm(diagram.reference.width)} × {mm(diagram.reference.height)} mm)
          </li>
        )}
      </ul>
    </div>
  );
}
