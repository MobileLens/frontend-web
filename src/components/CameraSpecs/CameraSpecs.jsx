import {
  formatAperture,
  formatAspectRatio,
  formatAutofocus,
  formatBinnedPitch,
  formatEquivalentAperture,
  formatEquivalentFocal,
  formatFocalLength,
  formatMegapixels,
  formatPixelPitch,
  formatSensorDimensions,
  formatSensorPixels,
  formatSensorSize,
  videoSummary,
} from "../../utils/camera";
import { equivalentFocalSpan, hasKnownSensorSize } from "../../utils/cameraCharts";
import { OIS_LABELS } from "../../utils/format";
import { photoSizesSummary } from "../../utils/photoResolutions";
import { formatSensorModel } from "../../utils/sensorModel";
import ChartCard from "../CameraCharts/ChartCard";
import FovDiagram from "../CameraCharts/FovDiagram";
import SensorScale from "../CameraCharts/SensorScale";
import Icon from "../Icon/Icon";
import "./CameraSpecs.css";

const EQUIVALENT_CAPTION = "35 mm equiv.";

// Where a group's chart sits open beside its tiles; the same breakpoint as in CameraSpecs.css.
const CHARTS_BESIDE = "(min-width: 900px)";

// The notable video modes, each with its note under it.
export function VideoLines({ modes }) {
  const entries = videoSummary(modes);

  if (entries.length === 0) return <span className="spec-value is-empty">—</span>;

  return (
    <ul className="spec-video-lines">
      {entries.map((entry) => (
        <li key={entry.text}>
          <span className="spec-video-line">{entry.text}</span>
          {entry.note && <span className="spec-caption">{entry.note}</span>}
        </li>
      ))}
    </ul>
  );
}

function Tile({ icon, title, value, caption, actual, detail, wide, children }) {
  return (
    <div className={`spec-tile ${wide ? "is-wide" : ""}`}>
      <div className="spec-tile-title">
        <Icon name={icon} />
        <span>{title}</span>
      </div>

      {children || <span className={`spec-value ${value === "—" ? "is-empty" : ""}`}>{value}</span>}
      {caption && <span className="spec-caption">{caption}</span>}

      {actual && actual !== "—" && (
        <div className="spec-actual">
          <strong>{actual}</strong> <span className="spec-caption">actual</span>
        </div>
      )}

      {detail && <span className="spec-detail">{detail}</span>}
    </div>
  );
}

// One camera's specs grouped like the mobile apps: optics, sensor, features, then video. With the
// phone's other cameras (and a label for each) it also draws, as the Android app does, the field of
// view of the rear lenses and their sensors to scale, this camera highlighted.
export default function CameraSpecs({ camera, cameras = [], lensLabel }) {
  const rear = camera.facing === "back" ? cameras.filter((item) => item.facing === "back") : [];
  const chartInput = (item) => ({ key: item.id, label: lensLabel?.(item) ?? "", camera: item, selected: item.id === camera.id });

  const fovInputs = rear.filter((item) => equivalentFocalSpan(item)).map(chartInput);
  const sensorInputs = rear.length
    ? rear.filter(hasKnownSensorSize).map(chartInput)
    : hasKnownSensorSize(camera) ? [chartInput(camera)] : [];
  const sensorModel = formatSensorModel(camera.sensorModel);
  const showFov = fovInputs.length >= 2;
  const showSensor = sensorInputs.length > 0;

  return (
    <div className="spec-groups">
      <section className={`spec-group ${showFov ? "has-chart" : ""}`}>
        <h3 className="spec-group-title">Optics</h3>
        <div className="spec-grid spec-grid-2 spec-grid-stack">
          <Tile
            icon="focal"
            title="Focal length"
            value={formatEquivalentFocal(camera)}
            caption={EQUIVALENT_CAPTION}
            actual={formatFocalLength(camera)}
          />
          <Tile
            icon="aperture"
            title="Aperture"
            value={formatEquivalentAperture(camera)}
            caption={EQUIVALENT_CAPTION}
            actual={formatAperture(camera)}
          />
        </div>
        {showFov && (
          <div className="spec-chart">
            <ChartCard id="phone-fov" icon="focal" title="Field of view framing" alwaysOpenWhen={CHARTS_BESIDE}>
              <FovDiagram inputs={fovInputs} />
            </ChartCard>
          </div>
        )}
      </section>

      <section className={`spec-group ${showSensor ? "has-chart" : ""}`}>
        <h3 className="spec-group-title">
          Sensor
          {sensorModel && <span className="spec-group-note">{sensorModel}</span>}
        </h3>
        <div className="spec-grid spec-grid-4">
          <Tile
            icon="grid"
            title="Resolution"
            value={formatMegapixels(camera.resolutionMp)}
            caption={formatSensorPixels(camera)}
            detail={photoSizesSummary(camera)}
          />
          <Tile
            icon="sensor"
            title="Sensor size"
            value={formatSensorSize(camera)}
            caption={formatSensorDimensions(camera)}
          />
          <Tile icon="grid" title="Pixel pitch" value={formatPixelPitch(camera)} detail={formatBinnedPitch(camera)} />
          <Tile icon="focal" title="Aspect ratio" value={formatAspectRatio(camera)} />
        </div>
        {showSensor && (
          <div className="spec-chart">
            <ChartCard id="phone-sensor" icon="sensor" title="Sensor size to scale" alwaysOpenWhen={CHARTS_BESIDE}>
              <SensorScale inputs={sensorInputs} />
            </ChartCard>
          </div>
        )}
      </section>

      <section>
        <h3 className="spec-group-title">Features</h3>
        <div className="spec-grid spec-grid-2">
          <Tile icon="stabilisation" title="Stabilisation" value={OIS_LABELS[camera.ois] || "—"} />
          <Tile icon="autofocus" title="Autofocus" value={formatAutofocus(camera)} />
        </div>
      </section>

      <div className="spec-grid">
        <Tile icon="video" title="Video" wide>
          <VideoLines modes={camera.videoModes} />
        </Tile>
      </div>

      {camera.note && <p className="spec-note">{camera.note}</p>}
    </div>
  );
}
