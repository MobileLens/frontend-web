import { useState } from "react";

import { logPosition } from "../../utils/cameraCharts";
import { formatEquivalentAperture, formatEquivalentFocal } from "../../utils/camera";
import { useElementWidth } from "../../utils/useElementWidth";
import SeriesMarker, { MarkerShape } from "./SeriesMarker";

const HIT_DISTANCE = 22;
const formatTick = (value) => String(Number(value.toFixed(1)));

const sameCamera = (a, b) => a.camera === b.camera || (a.camera?.id != null && a.camera.id === b.camera?.id);

function segmentDistance(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.min(1, Math.max(0, ((px - x1) * dx + (py - y1) * dy) / lengthSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/**
 * Every rear lens on log-log axes: 35 mm equivalent focal length (x) and aperture (y), lower =
 * more light. A zoom lens is a line across its range, a variable aperture a dashed vertical line.
 * Hover shows a lens's values; a click keeps them and calls onPick(lens).
 */
export default function ApertureChart({ chart, lensLabel, onPick, hint = "Point at a lens or tap it to see its values." }) {
  const [frameRef, width] = useElementWidth();
  const [hovered, setHovered] = useState(null);
  const [pinned, setPinned] = useState(null);

  const height = width && width < 500 ? 240 : 300;
  const plot = { left: 66, right: Math.max(width - 14, 80), top: 12, bottom: height - 46 };
  const x = (value) => plot.left + logPosition(value, chart.xDomain) * (plot.right - plot.left);
  const y = (value) => plot.bottom - logPosition(value, chart.yDomain) * (plot.bottom - plot.top);

  // The parent rebuilds the chart on every render, so a kept lens is an older copy: match it by
  // camera, never by identity (the pinned one may even come from another phone set).
  const current = (kept) =>
    kept && (chart.lenses.find((lens) => sameCamera(lens, kept) && lens.seriesIndex === kept.seriesIndex)
      ?? chart.lenses.find((lens) => sameCamera(lens, kept)));
  const active = current(hovered) ?? current(pinned) ?? null;
  const isActive = (lens) => active != null && sameCamera(lens, active) && lens.seriesIndex === active.seriesIndex;

  function nearest(event) {
    const box = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - box.left;
    const py = event.clientY - box.top;
    let best = null;
    let bestDistance = HIT_DISTANCE;

    for (const lens of chart.lenses) {
      const distance = segmentDistance(px, py, x(lens.x1), y(lens.y1), x(lens.x2), y(lens.y2));
      if (distance <= bestDistance) {
        best = lens;
        bestDistance = distance;
      }
    }
    return best;
  }

  function pick(lens) {
    setPinned(lens);
    if (lens) onPick?.(lens);
  }

  // Unselected lenses first, so the emphasised ones draw on top.
  const ordered = [...chart.lenses].sort((a, b) => Number(a.selected) - Number(b.selected));

  return (
    <div className="aperture-chart">
      <div ref={frameRef} className="chart-frame">
        {width > 0 && (
          <svg
            width={width}
            height={height}
            className="chart-svg"
            role="img"
            aria-label="Rear lenses by 35 mm equivalent focal length and aperture"
            onPointerMove={(event) => setHovered(nearest(event))}
            onPointerLeave={() => setHovered(null)}
            onClick={(event) => pick(nearest(event))}
          >
            {chart.yTicks.map((tick) => (
              <g key={`y${tick}`}>
                <line className="chart-grid" x1={plot.left} x2={plot.right} y1={y(tick)} y2={y(tick)} />
                <text className="chart-tick" x={plot.left - 8} y={y(tick)} textAnchor="end" dominantBaseline="middle">
                  f/{formatTick(tick)}
                </text>
              </g>
            ))}
            {chart.xTicks.map((tick) => (
              <g key={`x${tick}`}>
                <line className="chart-grid" x1={x(tick)} x2={x(tick)} y1={plot.top} y2={plot.bottom} />
                <text className="chart-tick" x={x(tick)} y={plot.bottom + 16} textAnchor="middle">{formatTick(tick)}</text>
              </g>
            ))}
            <line className="chart-axis" x1={plot.left} x2={plot.left} y1={plot.top} y2={plot.bottom} />
            <line className="chart-axis" x1={plot.left} x2={plot.right} y1={plot.bottom} y2={plot.bottom} />
            <text className="chart-axis-title" x={(plot.left + plot.right) / 2} y={height - 6} textAnchor="middle">
              Focal length, mm (35 mm equiv.)
            </text>
            <text
              className="chart-axis-title"
              transform={`translate(13 ${(plot.top + plot.bottom) / 2}) rotate(-90)`}
              textAnchor="middle"
            >
              Aperture (35 mm equiv.)
            </text>

            {active && (
              <g className="chart-guides" aria-hidden="true">
                <line x1={x(active.x1)} x2={x(active.x1)} y1={plot.top} y2={plot.bottom} />
                <line x1={plot.left} x2={plot.right} y1={y(active.y1)} y2={y(active.y1)} />
              </g>
            )}

            {ordered.map((lens) => {
              const r = lens.selected ? 6 : 4.5;
              const series = `series-${(lens.seriesIndex % 4) + 1}`;
              const segment = lens.shape !== "point";

              return (
                <g key={`${lens.seriesIndex}-${lens.camera.id}`} className={`chart-lens ${series} ${lens.selected ? "is-selected" : ""} ${isActive(lens) ? "is-active" : ""}`}>
                  {segment && (
                    <line
                      className={`chart-lens-line ${lens.shape === "aperture" ? "is-dashed" : ""}`}
                      x1={x(lens.x1)}
                      y1={y(lens.y1)}
                      x2={x(lens.x2)}
                      y2={y(lens.y2)}
                    />
                  )}
                  <MarkerShape index={lens.seriesIndex} x={x(lens.x1)} y={y(lens.y1)} r={r} className="chart-mark-fill" />
                  {segment && <MarkerShape index={lens.seriesIndex} x={x(lens.x2)} y={y(lens.y2)} r={r} className="chart-mark-fill" />}
                  {isActive(lens) && <circle className="chart-mark-ring" cx={x(lens.x1)} cy={y(lens.y1)} r={r + 4} />}
                </g>
              );
            })}
          </svg>
        )}
      </div>

      <div className="chart-readout" aria-live="polite">
        {active ? (
          <>
            <SeriesMarker index={active.seriesIndex} />
            <span>
              <strong>{active.phoneName} · {lensLabel(active.camera)}</strong>
              <span className="chart-readout-values">
                {formatEquivalentFocal(active.camera)} · {formatEquivalentAperture(active.camera)} (35 mm equiv.)
              </span>
            </span>
          </>
        ) : (
          <span className="chart-hint">{hint}</span>
        )}
      </div>

      <ul className="chart-legend">
        {chart.series.map((item) => (
          <li key={item.key}>
            <SeriesMarker index={item.index} />
            {item.name}
            {item.lenses.length === 0 && <span className="chart-legend-note"> (no data)</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
