import { useState } from "react";

import ApertureChart from "../../components/CameraCharts/ApertureChart";
import ChartCard from "../../components/CameraCharts/ChartCard";
import SensorScale from "../../components/CameraCharts/SensorScale";
import { buildApertureChart, hasKnownSensorSize } from "../../utils/cameraCharts";
import { compareSlots, slotLabel } from "../../utils/camera";
import { equivalentFocal } from "../../utils/format";

const phoneName = (phone) => [phone.brandName, phone.modelName].filter(Boolean).join(" ");

// The comparison's charts, as in the Android app: every rear lens on one focal length × aperture
// chart, and the sensors of one lens role (Wide, Telephoto…) to scale, with a Same framing view.
// Clicking a lens on the chart picks its role for the sensor chart.
export default function CompareCharts({ phones, slotsByPhone }) {
  const backSlots = [...new Set(slotsByPhone.flatMap((slots) => Object.keys(slots)))]
    .filter((slot) => slot.startsWith("back-"))
    .sort(compareSlots);

  const [chosenSlot, setChosenSlot] = useState("back-wide");
  const slot = backSlots.includes(chosenSlot) ? chosenSlot : backSlots[0];

  if (!slot) return null;

  const names = phones.map(phoneName);
  const selectedCameras = slotsByPhone.map((slots) => slots[slot] ?? null);
  const slotOf = (camera, seriesIndex) => Object.keys(slotsByPhone[seriesIndex]).find((key) => slotsByPhone[seriesIndex][key] === camera);

  const chart = buildApertureChart(
    phones.map((phone, index) => ({ key: phone.id, name: names[index], cameras: phone.cameras })),
    (camera) => selectedCameras.includes(camera),
  );

  const sensorInputs = selectedCameras.flatMap((camera, index) =>
    camera && hasKnownSensorSize(camera)
      ? [{ key: phones[index].id, label: names[index], camera, seriesIndex: index, selected: true }]
      : [],
  );

  return (
    <section className="compare-charts" aria-labelledby="compare-charts-title">
      <h2 id="compare-charts-title" className="compare-gallery-title">Charts</h2>

      <ChartCard
        id="compare-aperture"
        icon="aperture"
        title="Focal length × aperture"
        explanation="Each mark is one rear lens, placed by its 35 mm equivalent focal length and aperture. Further right means a narrower view; lower means more light in total and a shallower depth of field. A line is a zoom lens, a dashed line a variable aperture."
      >
        <ApertureChart
          chart={chart}
          lensLabel={(camera) => {
            const lens = chart.lenses.find((item) => item.camera === camera);
            return slotLabel(slotOf(camera, lens.seriesIndex));
          }}
          onPick={(lens) => setChosenSlot(slotOf(lens.camera, lens.seriesIndex))}
          hint={`Point at a lens to see its values. Highlighted: ${slotLabel(slot)}; click another lens to compare its sensors.`}
        />
      </ChartCard>

      <ChartCard id="compare-sensor" icon="sensor" title="Sensor size to scale">
        {backSlots.length > 1 && (
          <div className="lens-tabs compare-chart-lenses" role="group" aria-label="Lens">
            {backSlots.map((item) => {
              // "24 mm", or "70–120 mm" when the phones' lenses differ.
              const focals = slotsByPhone.map((slots) => slots[item]).filter(Boolean).map((camera) => equivalentFocal(camera)).filter(Boolean);
              const low = Math.min(...focals);
              const high = Math.max(...focals);
              const focal = focals.length ? `${low === high ? low : `${low}–${high}`} mm` : "";
              return (
                <button
                  key={item}
                  type="button"
                  className={`lens-tab ${item === slot ? "is-active" : ""}`}
                  aria-pressed={item === slot}
                  onClick={() => setChosenSlot(item)}
                >
                  <span className="lens-tab-name">{slotLabel(item)}</span>
                  <span className="lens-tab-focal">{focal}</span>
                </button>
              );
            })}
          </div>
        )}

        {sensorInputs.length > 0 ? (
          <SensorScale
            inputs={sensorInputs}
            multiSeries
            reference={sensorInputs.length === 1}
            sameFramingOption
            framingCameras={selectedCameras}
          />
        ) : (
          <p className="chart-card-explanation">No sensor size is known for the {slotLabel(slot).toLowerCase()} of these phones.</p>
        )}
      </ChartCard>
    </section>
  );
}
