import { useCallback, useRef, useState } from "react";
import Icon from "../../components/Icon/Icon";
import ReasonForm from "../../components/ReasonForm/ReasonForm";
import PhotoViewer from "../../components/PhotoViewer/PhotoViewer";
import { openInViewer } from "../../components/PhotoViewer/openInViewer";
import { getPendingMedia, reviewPhoto, updatePhotoMetadata } from "../../api/admin";
import { round } from "../../utils/format";
import { keepPreviews, loadPageOrLast, withoutRow } from "./adminPages";
import { EmptyNote, Field, LoadState, Pager, Section } from "./adminUi";
import { errorText, formatDateTime, useAdminData, useBusyIds } from "./adminUtils";
import { toNumber } from "./cameraSpec";

const PHOTO_FIELDS = [
  { key: "widthPx", label: "Width (px)", integer: true, required: true },
  { key: "heightPx", label: "Height (px)", integer: true, required: true },
  { key: "exifFocalLength", label: "Focal length (mm)" },
  { key: "exifFocalLength35mm", label: "35 mm equivalent (mm)" },
  { key: "exifAperture", label: "Aperture (f/)" },
  { key: "exifIso", label: "ISO" },
  { key: "exifShutterSpeed", label: "Shutter (s)" },
  { key: "exifDigitalZoom", label: "Digital zoom (×)" },
];

const PER_PAGE = 50;

function photoSummary(item) {
  return [
    item.exifFocalLength && `${round(item.exifFocalLength)} mm`,
    item.exifFocalLength35mm && `${round(item.exifFocalLength35mm)} mm equiv.`,
    item.exifAperture && `f/${round(item.exifAperture)}`,
    item.exifShutterSpeed && (item.exifShutterSpeed < 1 ? `1/${Math.round(1 / item.exifShutterSpeed)} s` : `${round(item.exifShutterSpeed)} s`),
    item.exifIso && `ISO ${item.exifIso}`,
    item.exifDigitalZoom > 1 && `${round(item.exifDigitalZoom)}× digital`,
  ].filter(Boolean).join(" · ");
}

function MetadataForm({ item, onSaved, onCancel }) {
  const [values, setValues] = useState(() =>
    Object.fromEntries(PHOTO_FIELDS.map(({ key }) => [key, item[key] ?? ""]))
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const changes = {};

    for (const { key, label, integer, required } of PHOTO_FIELDS) {
      const raw = String(values[key]).trim();

      if (raw === "") {
        if (required) {
          setError(`${label} is required.`);
          return;
        }
        if (item[key] !== null && item[key] !== undefined) changes[key] = null;
        continue;
      }

      // The same number rules as the camera form ("1,8", "4,000"; no "1e3"), then positive / whole.
      const number = toNumber(raw);
      if (!Number.isFinite(number) || number <= 0 || (integer && !Number.isInteger(number))) {
        setError(`${label} must be a positive ${integer ? "whole " : ""}number.`);
        return;
      }
      if (number !== item[key]) changes[key] = number;
    }

    if (Object.keys(changes).length === 0) {
      onCancel();
      return;
    }

    setSaving(true);
    setError("");

    try {
      await updatePhotoMetadata(item.id, changes);
      onSaved(changes);
    } catch (err) {
      setError(errorText(err, "Could not save the details."));
      setSaving(false);
    }
  }

  return (
    <form className="ui-form media-form" onSubmit={handleSubmit}>
      {PHOTO_FIELDS.map(({ key, label }) => (
        <Field key={key} label={label}>
          <input
            className="ui-input"
            inputMode="decimal"
            value={values[key]}
            onChange={(event) => setValues((prev) => ({ ...prev, [key]: event.target.value }))}
          />
        </Field>
      ))}

      {error && <p className="ui-alert ui-alert-error" role="alert">{error}</p>}

      <div className="ui-actions">
        <button type="submit" className="ui-btn ui-btn-small ui-btn-primary" disabled={saving}>
          <Icon name="save" /> {saving ? "Saving…" : "Save"}
        </button>
        <button type="button" className="ui-btn ui-btn-small" onClick={onCancel} disabled={saving}>
          <Icon name="close" /> Cancel
        </button>
      </div>
    </form>
  );
}

export default function MediaTab({ notify, onChanged }) {
  const [page, setPage] = useState(1);
  const shown = useRef(null);
  const load = useCallback(async () => {
    const result = await loadPageOrLast(getPendingMedia, page, PER_PAGE);
    shown.current = keepPreviews(shown.current, result);
    return shown.current;
  }, [page]);
  const { data, loading, reloading, error, reload, setData } = useAdminData(load);
  const photos = data?.data;
  const [editingId, setEditingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const { isBusy, run } = useBusyIds();
  const [viewerIndex, setViewerIndex] = useState(null);
  // Closed once no photos are left: an index of -1 would break the viewer.
  const viewerAt = viewerIndex !== null && photos?.length > 0 ? Math.min(viewerIndex, photos.length - 1) : null;

  // Then the page is loaded again: the photos after it move up, and "Next" would skip as many.
  function drop(id) {
    setData((prev) => withoutRow(prev, id));
    reload();
    onChanged();
  }

  function changePage(next) {
    shown.current = null; // coming back to a page signs its links anew
    setEditingId(null);
    setDeletingId(null);
    setPage(next);
    window.scrollTo(0, 0);
  }

  function decide(item, status, reason) {
    run(item.id, async () => {
      try {
        await reviewPhoto(item.id, status, reason);
        drop(item.id);
        notify(status === "verified" ? "Published." : "Deleted.");
      } catch (err) {
        // Someone else decided first.
        if (err.code === "MEDIA_ALREADY_DELETED" || err.code === "ALREADY_REVIEWED") drop(item.id);
        notify(errorText(err, "Could not update the photo."), "error");
      }
    });
  }

  function handleSaved(item, changes) {
    setData((prev) => ({ ...prev, data: prev.data.map((row) => (row.id === item.id ? { ...row, ...changes } : row)) }));
    setEditingId(null);
    notify("Details saved.");
  }

  return (
    <Section title="Waiting for verification" count={data?.total}>
      {viewerAt !== null && (
        <PhotoViewer photos={photos} initialIndex={viewerAt} onClose={() => setViewerIndex(null)} />
      )}

      <p className="admin-hint admin-section-intro">
        Verified photos become public in the phone's gallery. Deleting removes the file for good.
        Preview links expire after an hour; reload the tab if they stop working.
      </p>

      {/* Not while refilling the same page after a decision: the line would push the photos down and up. */}
      <LoadState loading={loading} reloading={reloading && data?.page !== page} error={error} errorMessage="Could not load the photos." />
      {photos?.length === 0 && !reloading && <EmptyNote>No photos are waiting.</EmptyNote>}

      <div className="image-manager-grid">
        {photos?.map((item, index) => (
          <div key={item.id} className="image-card">
            <a
              className="image-preview"
              href={item.url}
              target="_blank"
              rel="noreferrer"
              onClick={(event) => openInViewer(event, () => setViewerIndex(index))}
            >
              <img src={item.thumbUrl || item.url} alt="Pending sample photo" loading="lazy" />
            </a>

            <div className="image-card-footer">
              <div className="image-card-title">
                Photo · {item.widthPx}×{item.heightPx}
              </div>
              {photoSummary(item) && (
                <div className="admin-meta">{photoSummary(item)}</div>
              )}
              <div className="admin-meta">Uploaded {formatDateTime(item.uploadDate)}</div>

              {editingId === item.id ? (
                <MetadataForm
                  item={item}
                  onSaved={(changes) => handleSaved(item, changes)}
                  onCancel={() => setEditingId(null)}
                />
              ) : deletingId === item.id ? (
                <ReasonForm
                  title="Delete this photo permanently?"
                  confirmLabel="Delete"
                  confirmIcon="trash"
                  danger
                  busy={isBusy(item.id)}
                  onConfirm={(reason) => decide(item, "deleted", reason)}
                  onCancel={() => setDeletingId(null)}
                />
              ) : (
                <div className="ui-actions">
                  <button type="button" className="ui-btn ui-btn-small ui-btn-primary" disabled={isBusy(item.id)} onClick={() => decide(item, "verified")}>
                    <Icon name="check" /> Verify
                  </button>
                  <button type="button" className="ui-btn ui-btn-small" disabled={isBusy(item.id)} onClick={() => setEditingId(item.id)}>
                    <Icon name="edit" /> Edit
                  </button>
                  <button type="button" className="ui-btn ui-btn-small ui-btn-danger" disabled={isBusy(item.id)} onClick={() => setDeletingId(item.id)}>
                    <Icon name="trash" /> Delete
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {data && <Pager page={data.page} totalPages={Math.ceil(data.total / PER_PAGE)} onChange={changePage} />}
    </Section>
  );
}
