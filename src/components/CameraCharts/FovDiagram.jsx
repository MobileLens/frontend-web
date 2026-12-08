import { buildFovFrames } from "../../utils/cameraCharts";
import { useElementWidth } from "../../utils/useElementWidth";

const MAX_HEIGHT = 200;
const PAD = 8;

/**
 * How much of the scene each rear lens takes in: nested 4:3 frames by 35 mm equivalent focal
 * length, the widest lens filling the frame. A zoom lens adds a dashed frame for its long end.
 * inputs: [{ key, label, camera, selected }].
 */
export default function FovDiagram({ inputs }) {
  const [frameRef, available] = useElementWidth();
  const frames = buildFovFrames(inputs);
  if (frames.length === 0) return null;

  const width = Math.min(available, Math.round((MAX_HEIGHT * 4) / 3));
  const height = Math.round((width * 3) / 4);
  const usableW = width - PAD * 2;
  const usableH = height - PAD * 2;
  const centred = (scale) => ({
    x: (width - usableW * scale) / 2,
    y: (height - usableH * scale) / 2,
    width: usableW * scale,
    height: usableH * scale,
    rx: 4,
  });

  return (
    <div className="fov-diagram">
      <div ref={frameRef} className="chart-frame">
        {width > 0 && (
          <svg width={width} height={height} className="chart-svg chart-stage fov-stage" role="img" aria-label="Field of view of each rear lens">
            {[1, 2].map((third) => (
              <g key={third} className="chart-grid">
                <line x1={(width / 3) * third} x2={(width / 3) * third} y1={0} y2={height} />
                <line x1={0} x2={width} y1={(height / 3) * third} y2={(height / 3) * third} />
              </g>
            ))}
            {frames.map((frame) => (
              <g key={frame.key} className={frame.selected ? "is-primary" : "is-muted"}>
                <rect className={`fov-frame ${frame.selected ? "is-selected" : ""}`} {...centred(frame.scale)} />
                {frame.innerScale && <rect className="fov-frame is-zoom-end" {...centred(frame.innerScale)} />}
              </g>
            ))}
          </svg>
        )}
      </div>

      <ul className="chart-legend">
        {frames.map((frame) => (
          <li key={frame.key} className={frame.selected ? "is-selected" : ""}>
            <span className={`chart-dot ${frame.selected ? "is-primary" : "is-muted"}`} aria-hidden="true" />
            {frame.label} ({Math.round(frame.focal)}{frame.focalMax ? `–${Math.round(frame.focalMax)}` : ""} mm)
          </li>
        ))}
      </ul>
    </div>
  );
}
