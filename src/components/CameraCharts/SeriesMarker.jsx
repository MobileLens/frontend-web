// Each phone has its own colour and shape (circle, square, triangle, diamond), so a series can be
// told apart without colour too.
export function MarkerShape({ index, x, y, r, className = "", ...rest }) {
  switch (index % 4) {
    case 1: {
      const half = r * 0.85;
      return <rect x={x - half} y={y - half} width={half * 2} height={half * 2} className={className} {...rest} />;
    }
    case 2: {
      const t = r * 1.15;
      return <polygon points={`${x},${y - t} ${x + t * 0.866},${y + t * 0.5} ${x - t * 0.866},${y + t * 0.5}`} className={className} {...rest} />;
    }
    case 3: {
      const d = r * 1.15;
      return <polygon points={`${x},${y - d} ${x + d},${y} ${x},${y + d} ${x - d},${y}`} className={className} {...rest} />;
    }
    default:
      return <circle cx={x} cy={y} r={r} className={className} {...rest} />;
  }
}

/** The legend swatch: the series' shape in its colour. */
export default function SeriesMarker({ index }) {
  return (
    <svg className={`chart-swatch series-${(index % 4) + 1}`} width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <MarkerShape index={index} x={6} y={6.4} r={4.6} className="chart-mark-fill" />
    </svg>
  );
}
