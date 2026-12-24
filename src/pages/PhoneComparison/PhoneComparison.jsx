import { Fragment, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { compareSmartphones } from "../../api/smartphones";
import {
  MAX_COMPARE_PHONES,
  addPhoneToCompare,
  clearComparePhones,
  forgetMissingComparePhones,
  getComparePhones,
  removePhoneFromCompare,
  restoreComparePhones,
  touchComparePhones,
} from "../../api/compare";
import { VideoLines } from "../../components/CameraSpecs/CameraSpecs";
import Icon from "../../components/Icon/Icon";
import { PhoneImage } from "../../components/PhoneCard/PhoneCard";
import { PhoneThumb } from "../../components/PhoneSearch/PhoneSearch";
import {
  comparisonSlots,
  compareSlots,
  equivalentAperture,
  formatAperture,
  formatAutofocus,
  formatEquivalentAperture,
  formatEquivalentFocal,
  formatBinnedPitch,
  formatFocalLength,
  formatMegapixels,
  formatPixelPitch,
  formatSensorSize,
  largestPhotoMp,
  slotLabel,
} from "../../utils/camera";
import { OIS_LABELS, formatReleaseDate, round } from "../../utils/format";
import { photoSizesSummary } from "../../utils/photoResolutions";
import { loadError } from "../../utils/requestErrors";
import { formatSensorModel } from "../../utils/sensorModel";
import { useCompareList } from "../../utils/useCompareList";
import CompareCharts from "./CompareCharts";
import CompareGallery from "./CompareGallery";
import ComparePicker from "./ComparePicker";
import "./PhoneComparison.css";

const GENERAL_ROWS = [
  { label: "Release date", value: (phone) => (phone.releaseDate ? formatReleaseDate(phone.releaseDate) : null) },
  { label: "Views", value: (phone) => phone.viewCount.toLocaleString("en-US") },
  { label: "Cameras", value: (phone) => String(phone.cameras.length), score: (phone) => phone.cameras.length },
  { label: "Data verified", value: (phone) => (phone.verified ? "Yes" : "No") },
  { label: "Model codes", value: (phone) => (phone.buildModels.length ? phone.buildModels.join(", ") : null) },
];

// `score` marks the best value in a row; higher wins unless `lowerIsBetter`. Scores are rounded
// like the values on screen, so two cameras that read the same tie.
//
// The winner on light is the 35 mm equivalent aperture: a lower actual f-number can still mean less
// light when the sensor is smaller. Likewise the winner on resolution is the largest photo the
// camera app takes, not the sensor's pixel count (a 50 MP sensor may only output 12.5 MP); with
// unknown photo sizes the sensor counts.
const CAMERA_ROWS = [
  { label: "Focal length (35 mm equiv.)", value: formatEquivalentFocal },
  { label: "Focal length (actual)", value: formatFocalLength },
  {
    label: "Aperture (35 mm equiv.)",
    value: formatEquivalentAperture,
    score: (camera) => {
      const aperture = equivalentAperture(camera);
      return aperture ? round(aperture, 1) : null;
    },
    lowerIsBetter: true,
  },
  { label: "Aperture (actual)", value: formatAperture },
  {
    label: "Resolution",
    value: (camera) => {
      const photos = photoSizesSummary(camera);
      return (
        <>
          {formatMegapixels(camera.resolutionMp)}
          {photos && <span className="compare-cell-note">{photos}</span>}
        </>
      );
    },
    score: largestPhotoMp,
  },
  {
    label: "Sensor size",
    value: (camera) => [formatSensorSize(camera), formatSensorModel(camera.sensorModel)].filter(Boolean).join(" · "),
    score: (camera) => camera.sensorDenominator ?? camera.sensorDenominatorApprox,
    lowerIsBetter: true,
  },
  {
    label: "Pixel pitch",
    value: (camera) => {
      const binned = formatBinnedPitch(camera);
      return (
        <>
          {formatPixelPitch(camera)}
          {binned && <span className="compare-cell-note">{binned}</span>}
        </>
      );
    },
    score: (camera) => (camera.pixelPitchUm ? round(camera.pixelPitchUm, 2) : null),
  },
  { label: "Stabilisation", value: (camera) => OIS_LABELS[camera.ois] || null },
  { label: "Autofocus", value: formatAutofocus },
  { label: "Video", value: (camera) => <VideoLines modes={camera.videoModes} /> },
];

const UNDO_MS = 8000;

function bestIndexes(values, lowerIsBetter) {
  const scored = values.filter((value) => typeof value === "number" && Number.isFinite(value));
  if (scored.length < 2) return new Set();

  const best = lowerIsBetter ? Math.min(...scored) : Math.max(...scored);
  if (scored.every((value) => value === best)) return new Set();

  return new Set(values.flatMap((value, index) => (value === best ? [index] : [])));
}

function Compare() {
  const selected = useCompareList();
  const [details, setDetails] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Looking at the comparison keeps it from expiring (the list was read, and a stale one
  // dropped, during the first render, before this runs).
  useEffect(() => {
    if (selected.length > 0) touchComparePhones();
  }, [selected.length]);

  const ids = selected.map((phone) => phone.id);
  const idsKey = ids.join(",");

  useEffect(() => {
    const phoneIds = idsKey ? idsKey.split(",") : [];
    if (phoneIds.length < 2) return undefined;

    let ignore = false;

    async function loadDetails() {
      setLoading(true);
      setError("");

      try {
        const data = await compareSmartphones(phoneIds);

        if (!ignore) {
          setDetails(data);

          // The API skips phones deleted from the catalogue; without this they would stay in the
          // list with nothing on the page to remove them by.
          const gone = forgetMissingComparePhones(phoneIds, data.map((phone) => phone.id));
          if (gone.length > 0) {
            const names = gone.map((phone) => [phone.brandName, phone.modelName].filter(Boolean).join(" ") || "A phone");
            setNotice(`${names.join(", ")} ${gone.length === 1 ? "is" : "are"} no longer in the catalogue and ${gone.length === 1 ? "was" : "were"} removed from the comparison.`);
          }
        }
      } catch (err) {
        console.error(err);

        if (!ignore) {
          setError(loadError(err, "Could not load comparison data."));
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadDetails();

    return () => {
      ignore = true;
    };
  }, [idsKey]);

  // The list before the last removal, so it can be put back. The loaded details stay, so an undo
  // shows the phone again at once.
  const [undo, setUndo] = useState(null);

  useEffect(() => {
    if (!undo) return undefined;
    const timer = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [undo]);

  function handleAdd(phone) {
    setUndo(null);
    addPhoneToCompare({
      id: phone.id,
      modelName: phone.modelName,
      brandName: phone.brandName,
      imageUrl: phone.imageUrl,
      imageThumbUrl: phone.imageThumbUrl,
    });
  }

  function handleRemove(phoneId) {
    const before = getComparePhones();
    const removed = before.find((phone) => phone.id === phoneId);
    removePhoneFromCompare(phoneId);
    setUndo({ list: before, text: `Removed ${[removed?.brandName, removed?.modelName].filter(Boolean).join(" ") || "the phone"}.` });
  }

  function handleClear() {
    const before = getComparePhones();
    clearComparePhones();
    setUndo({ list: before, text: "Comparison cleared." });
  }

  function handleUndo() {
    restoreComparePhones(undo.list);
    setUndo(null);
  }

  // Phones deleted from the catalogue are skipped by the API.
  const phones = ids.length >= 2 ? details.filter((phone) => ids.includes(phone.id)) : [];
  // Lenses of one type are lined up by focal length (a lone 5× telephoto sits beside the other phone's 5×, not its 3×).
  const slotsByPhone = comparisonSlots(phones.map((phone) => phone.cameras));
  const slots = [...new Set(slotsByPhone.flatMap((slots) => Object.keys(slots)))].sort(compareSlots);

  return (
    <main className="page">
      <div className="page-inner">
        <header className="page-header">
          <h1 className="page-title">Compare phones</h1>
          <span className="page-subtitle">
            {selected.length} of {MAX_COMPARE_PHONES} selected
            {selected.length > 0 && (
              <> · <button type="button" className="compare-clear" onClick={handleClear}>Clear</button></>
            )}
          </span>
        </header>

        {selected.length < MAX_COMPARE_PHONES && <ComparePicker excludeIds={ids} onPick={handleAdd} />}

        {selected.length < 2 && (
          <div className="compare-empty">
            {selected.length === 1 && (
              <div className="compare-chip">
                <PhoneThumb phone={selected[0]} />
                <Link to={`/phone/${selected[0].id}`} className="compare-chip-name">
                  {selected[0].brandName} {selected[0].modelName}
                </Link>
                <button
                  type="button"
                  className="compare-remove"
                  aria-label={`Remove ${selected[0].modelName}`}
                  onClick={() => handleRemove(selected[0].id)}
                >
                  <Icon name="close" />
                </button>
              </div>
            )}
            <p className="page-status">
              Add at least 2 phones to compare them — search above, or use “Add to compare” on a phone's page
              in the <Link to="/browse" className="text-link">catalogue</Link>.
            </p>
          </div>
        )}

        {selected.length >= 2 && loading && phones.length === 0 && (
          <div className="skeleton compare-skeleton" aria-hidden="true" />
        )}

        {notice && <p className="page-status" role="status">{notice}</p>}
        {error && selected.length >= 2 && <p className="page-status page-status-error">{error}</p>}

        {phones.length >= 2 && (
          <div className="compare-table-wrap">
            <table className="compare-table" style={{ "--compare-cols": phones.length }}>
              <thead>
                <tr>
                  <th scope="col" className="compare-corner" />
                  {phones.map((phone) => (
                    <th key={phone.id} scope="col" className="compare-phone">
                      <button
                        type="button"
                        className="compare-remove"
                        aria-label={`Remove ${phone.modelName} from comparison`}
                        onClick={() => handleRemove(phone.id)}
                      >
                        <Icon name="close" />
                      </button>
                      <Link to={`/phone/${phone.id}`} className="compare-phone-link">
                        <span className="compare-phone-image"><PhoneImage phone={phone} /></span>
                        {phone.brandName && <span className="phone-brand">{phone.brandName}</span>}
                        <span className="compare-phone-model">{phone.modelName}</span>
                      </Link>
                      <Link to={`/phone/${phone.id}/reviews`} className="text-link compare-reviews">
                        <Icon name="comment" /> Reviews
                      </Link>
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                <tr className="compare-group">
                  <th colSpan={phones.length + 1} scope="colgroup">General</th>
                </tr>
                {GENERAL_ROWS.map((row) => {
                  const best = row.score ? bestIndexes(phones.map(row.score)) : new Set();

                  return (
                    <tr key={row.label}>
                      <th scope="row">{row.label}</th>
                      {phones.map((phone, index) => (
                        <td key={phone.id} className={best.has(index) ? "compare-best" : ""}>
                          {row.value(phone) ?? "—"}
                        </td>
                      ))}
                    </tr>
                  );
                })}

                {slots.map((slot) => (
                  <Fragment key={slot}>
                    <tr className="compare-group">
                      <th colSpan={phones.length + 1} scope="colgroup">{slotLabel(slot)}</th>
                    </tr>
                    {CAMERA_ROWS.map((row) => {
                      const cameras = slotsByPhone.map((slots) => slots[slot]);
                      const best = row.score
                        ? bestIndexes(cameras.map((camera) => (camera ? row.score(camera) : null)), row.lowerIsBetter)
                        : new Set();

                      return (
                        <tr key={row.label}>
                          <th scope="row">{row.label}</th>
                          {cameras.map((camera, index) => (
                            <td
                              key={phones[index].id}
                              className={`${best.has(index) ? "compare-best" : ""} ${camera ? "" : "compare-missing"}`}
                            >
                              {camera ? row.value(camera) ?? "—" : "Not present"}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {phones.length >= 2 && (
          <p className="compare-legend">
            <span className="compare-best-swatch" aria-hidden="true" /> Best value in the row. The 35 mm equivalent
            aperture decides which camera gathers more light; the actual f-number alone doesn't.
          </p>
        )}

        {phones.length >= 2 && <CompareCharts phones={phones} slotsByPhone={slotsByPhone} />}

        {phones.length >= 2 && <CompareGallery phones={phones} slots={slots} slotsByPhone={slotsByPhone} />}

        {undo && (
          <div className="compare-undo" role="status">
            <span className="compare-undo-text">{undo.text}</span>
            <button type="button" className="compare-undo-button" onClick={handleUndo}>Undo</button>
            <button type="button" className="compare-undo-close" aria-label="Dismiss" onClick={() => setUndo(null)}>
              <Icon name="close" />
            </button>
          </div>
        )}
      </div>
    </main>
  );
}

export default Compare;
