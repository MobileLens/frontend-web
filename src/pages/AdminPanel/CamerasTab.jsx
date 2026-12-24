import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { getPendingCameras, reviewCamera } from "../../api/admin";
import { getSmartphoneById, updateSmartphone } from "../../api/smartphones";
import Icon from "../../components/Icon/Icon";
import ReasonForm from "../../components/ReasonForm/ReasonForm";
import { CAMERA_TYPE_LABELS, OIS_LABELS, formatVideoMode, round } from "../../utils/format";
import {
  formatAperture,
  formatEquivalentAperture,
  formatEquivalentFocal,
  formatFocalLength,
  formatPixelPitch,
  formatSensorSize,
} from "../../utils/camera";
import { formatPhotoSizes, singleSizeWarning } from "../../utils/photoResolutions";
import CameraForm from "./CameraForm";
import { equivalentSource, formatCropFactor, isEquivalentApproximate } from "./cameraSpec";
import { SingleSizeWarning } from "./PhotoSizesEditor";
import PhoneDetailsForm from "./PhoneDetailsForm";
import { loadPageOrLast, withoutRow } from "./adminPages";
import { EmptyNote, LoadState, Pager, Section } from "./adminUi";
import { errorText, formatDateTime, phoneName, useAdminData } from "./adminUtils";

function Spec({ label, children }) {
  return (
    <div className="admin-spec-item">
      <span className="admin-spec-label">{label}</span>
      <span className="admin-spec-value">{children || "—"}</span>
    </div>
  );
}

// "24 mm eq. (6.9 mm)"; only the actual value when the crop factor is unknown.
function withEquivalent(equivalent, actual) {
  return equivalent === "—" ? `${actual} actual` : `${equivalent} eq. (${actual})`;
}

function sampleSummary(samples) {
  if (!samples || !(samples.needsApertureSamples || samples.needsZoomSamples)) return null;
  if (samples.satisfied) return "Sample coverage complete";

  return "Samples: " + [
    samples.needsApertureSamples && `apertures ${samples.apertureValues}/${samples.required}`,
    samples.needsZoomSamples && `focal lengths ${samples.focalLengthValues}/${samples.required}`,
  ].filter(Boolean).join(", ");
}

const PER_PAGE = 50;

// The submissions of one phone, in the order they arrived; phones keep the order of their oldest one.
function groupByPhone(cameras) {
  const groups = new Map();

  for (const camera of cameras || []) {
    if (!groups.has(camera.smartphoneId)) {
      groups.set(camera.smartphoneId, { id: camera.smartphoneId, phone: camera.phone, cameras: [] });
    }
    groups.get(camera.smartphoneId).cameras.push(camera);
  }

  return [...groups.values()];
}

// Brand, model, date, codes and image of the phone, corrected before its cameras go public.
function PhoneEditBox({ phoneId, notify, onSaved, onCancel }) {
  const load = useCallback(() => getSmartphoneById(phoneId, { fresh: true }), [phoneId]);
  const { data: phone, loading, reloading, error } = useAdminData(load);

  async function save(values) {
    await updateSmartphone(phoneId, values);
    notify(phone.verified ? "Phone saved." : "Phone saved and verified.");
    onSaved();
  }

  return (
    <div className="admin-submission-form">
      <LoadState loading={loading} reloading={reloading} error={error} errorMessage="Could not load the phone." />
      {phone && (
        <PhoneDetailsForm
          phone={phone}
          submitLabel={phone.verified ? "Save phone" : "Save & verify phone"}
          onSubmit={save}
          onCancel={onCancel}
        />
      )}
    </div>
  );
}

// partial: the queue has more pages, so the phone may have more cameras than `group` holds.
function PhoneGroup({ group, partial, notify, onDropped, onChanged, onPhoneChanged, decide }) {
  const [editingPhone, setEditingPhone] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [rejectingId, setRejectingId] = useState(null);
  const [busy, setBusy] = useState(false);
  // An equivalent that was only worked out needs a look, so those cameras are approved one by one.
  const ready = group.cameras.filter((camera) => !isEquivalentApproximate(camera));
  const approximateCount = group.cameras.length - ready.length;

  async function quickDecide(camera, status, reason) {
    setBusy(true);

    try {
      await decide(camera, status, reason && { reason });
    } catch (err) {
      notify(errorText(err, "Could not review the submission."), "error");
    } finally {
      setBusy(false);
    }
  }

  // One at a time: the backend refuses a camera that duplicates one approved a moment ago.
  // The dashboard is refreshed once at the end, not once per camera.
  async function approveAll() {
    setBusy(true);
    let approved = 0;
    let dropped = 0;
    const failures = [];

    for (const camera of ready) {
      try {
        await reviewCamera(camera.id, "approved");
        onDropped(camera.id, false);
        approved += 1;
        dropped += 1;
      } catch (err) {
        if (err.code === "ALREADY_REVIEWED") {
          onDropped(camera.id, false);
          dropped += 1;
        } else {
          failures.push(`${CAMERA_TYPE_LABELS[camera.type] || "Camera"}: ${errorText(err, "could not be approved")}`);
        }
      }
    }

    setBusy(false);
    if (dropped > 0) onChanged();

    if (failures.length > 0) {
      notify(`Approved ${approved} of ${ready.length}. ${failures.join(" ")}`, "error");
    } else {
      notify(`Approved ${approved} ${approved === 1 ? "camera" : "cameras"} of ${phoneName(group.phone)}.`);
    }
  }

  return (
    <article className="admin-submission-group">
      <header className="admin-submission-head">
        <div className="admin-submission-phone">
          {group.phone?.imageThumbUrl || group.phone?.imageUrl ? (
            <img className="admin-phone-thumb" src={group.phone.imageThumbUrl || group.phone.imageUrl} alt="" loading="lazy" />
          ) : (
            <span className="admin-phone-thumb" aria-hidden="true" />
          )}
          <div>
            <h3 className="admin-submission-title">
              <Link to={`/phone/${group.id}`}>{phoneName(group.phone)}</Link>
            </h3>
            <span className="admin-meta">
              {group.cameras.length} {group.cameras.length === 1 ? "camera" : "cameras"} {partial ? "on this page" : "waiting"}
              {approximateCount > 0 && ` · ${approximateCount} with an approximate equivalent, to approve one by one`}
            </span>
          </div>
        </div>

        <div className="ui-actions">
          <button type="button" className="ui-btn ui-btn-small" disabled={busy} onClick={() => setEditingPhone((open) => !open)}>
            <Icon name="edit" /> {editingPhone ? "Close phone details" : "Edit phone"}
          </button>
          {/* Not while a camera is open in "Edit & approve": its corrections would be lost. */}
          <button
            type="button"
            className="ui-btn ui-btn-small ui-btn-primary"
            disabled={busy || editingId !== null || ready.length === 0}
            title={editingId !== null ? "Finish or cancel the camera you are editing first." : undefined}
            onClick={approveAll}
          >
            <Icon name="check" /> {busy ? "Working…" : approximateCount > 0 ? `Approve the rest (${ready.length})` : `Approve all (${ready.length})`}
          </button>
        </div>
      </header>

      {editingPhone && (
        <PhoneEditBox
          phoneId={group.id}
          notify={notify}
          onCancel={() => setEditingPhone(false)}
          onSaved={() => {
            setEditingPhone(false);
            onPhoneChanged();
          }}
        />
      )}

      <div className="admin-cameras-grid">
        {group.cameras.map((camera) => {
          const samples = sampleSummary(camera.samples);
          const approximate = isEquivalentApproximate(camera);

          if (editingId === camera.id) {
            return (
              <div key={camera.id} className="admin-camera-card admin-camera-card-wide">
                <CameraForm
                  camera={camera}
                  submitLabel="Approve with these values"
                  onSubmit={(spec) => decide(camera, "approved", spec)}
                  onCancel={() => setEditingId(null)}
                />
              </div>
            );
          }

          return (
            <div key={camera.id} className="admin-camera-card">
              <div>
                <div className="admin-camera-card-header">
                  <h4 className="admin-camera-card-title">{CAMERA_TYPE_LABELS[camera.type] || "Camera"}</h4>
                  <span className="admin-camera-badge-facing">{camera.facing}</span>
                </div>
                <p className="admin-meta">Submitted {formatDateTime(camera.submittedAt)}</p>

                <div className="admin-camera-specs-grid">
                  <Spec label="Sensor resolution">{camera.resolutionMp && `${round(camera.resolutionMp)} MP`}</Spec>
                  <Spec label="Photo sizes">{formatPhotoSizes(camera)}</Spec>
                  <Spec label="Sensor">
                    {[formatSensorSize(camera) !== "—" && formatSensorSize(camera), camera.sensorModel].filter(Boolean).join(" · ")}
                  </Spec>
                  <Spec label="Pixel pitch">{formatPixelPitch(camera)}</Spec>
                  <Spec label="Focal length">
                    {camera.focalLengthMm && withEquivalent(formatEquivalentFocal(camera), formatFocalLength(camera))}
                  </Spec>
                  <Spec label="Aperture">
                    {camera.aperture && withEquivalent(formatEquivalentAperture(camera), formatAperture(camera))}
                  </Spec>
                  <Spec label="Stabilisation">{OIS_LABELS[camera.ois]}</Spec>
                  <Spec label="Equivalent from">{equivalentSource(camera)}</Spec>
                  <Spec label="Crop factor">{formatCropFactor(camera)}</Spec>
                  <Spec label="Video">
                    {camera.videoModes?.length ? camera.videoModes.map(formatVideoMode).join(", ") : null}
                  </Spec>
                </div>

                {approximate && (
                  <p className="admin-meta admin-warning">
                    The 35 mm equivalent is approximate. If you know the real one, enter it with “Edit &amp; approve”.
                  </p>
                )}

                {samples && (
                  <p className={`admin-meta ${camera.samples.satisfied ? "" : "admin-warning"}`}>{samples}</p>
                )}

                <SingleSizeWarning
                  warning={singleSizeWarning(camera.photoResolutionsMp || [], camera.resolutionMp, camera.activeResolutionMp)}
                  resolutionMp={camera.resolutionMp}
                />
              </div>

              <div className="ui-actions">
                <button type="button" className="ui-btn ui-btn-small ui-btn-primary" disabled={busy} onClick={() => quickDecide(camera, "approved")}>
                  <Icon name="check" /> {approximate ? "Approve with ≈" : "Approve"}
                </button>
                <button type="button" className="ui-btn ui-btn-small" disabled={busy} onClick={() => setEditingId(camera.id)}>
                  <Icon name="edit" /> Edit &amp; approve
                </button>
                <button type="button" className="ui-btn ui-btn-small ui-btn-danger" disabled={busy} onClick={() => setRejectingId(camera.id)}>
                  <Icon name="close" /> Reject
                </button>
              </div>

              {rejectingId === camera.id && (
                <ReasonForm
                  title="Reject this submission? This cannot be undone."
                  confirmLabel="Reject"
                  confirmIcon="close"
                  danger
                  busy={busy}
                  onConfirm={(reason) => quickDecide(camera, "rejected", reason)}
                  onCancel={() => setRejectingId(null)}
                />
              )}
            </div>
          );
        })}
      </div>
    </article>
  );
}

export default function CamerasTab({ notify, onChanged }) {
  const [page, setPage] = useState(1);
  const load = useCallback(() => loadPageOrLast(getPendingCameras, page, PER_PAGE), [page]);
  const { data, loading, reloading, error, setData, reload } = useAdminData(load);
  const cameras = data?.data;
  const totalPages = data ? Math.ceil(data.total / PER_PAGE) : 0;

  // The page is loaded again after a decision: the cameras after it move up, and "Next" would skip as many.
  function refresh() {
    reload();
    onChanged();
  }

  // refreshNow: false when the caller refreshes itself, once for many cameras.
  function drop(id, refreshNow = true) {
    setData((prev) => withoutRow(prev, id));
    if (refreshNow) refresh();
  }

  // Throws on failure so the edit form can show the message.
  async function decide(camera, status, details) {
    try {
      await reviewCamera(camera.id, status, details);
      drop(camera.id);
      notify(status === "approved" ? "Camera approved." : "Camera rejected.");
    } catch (err) {
      if (err.code === "ALREADY_REVIEWED") {
        drop(camera.id);
        notify("Someone else has already reviewed this submission.", "error");
        return;
      }
      throw err;
    }
  }

  const groups = groupByPhone(cameras);

  return (
    <Section title="Waiting for review" count={data?.total}>
      <p className="admin-hint admin-section-intro">
        Sample photos are informational: a camera can be approved without them, e.g. from the
        manufacturer's spec sheet. Use “Edit &amp; approve” to fix a camera, “Edit phone” to fix the phone itself.
      </p>

      {/* Not while refilling the same page after a decision: the line would push the cameras down and up. */}
      <LoadState loading={loading} reloading={reloading && data?.page !== page} error={error} errorMessage="Could not load camera submissions." />
      {cameras?.length === 0 && !reloading && <EmptyNote>No camera submissions are waiting.</EmptyNote>}

      {groups.map((group) => (
        <PhoneGroup
          key={group.id}
          group={group}
          notify={notify}
          decide={decide}
          onDropped={drop}
          onChanged={refresh}
          onPhoneChanged={refresh}
          partial={totalPages > 1}
        />
      ))}

      {data && (
        <Pager
          page={data.page}
          totalPages={totalPages}
          onChange={(next) => {
            setPage(next);
            window.scrollTo(0, 0);
          }}
        />
      )}
    </Section>
  );
}
