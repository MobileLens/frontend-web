import { useCallback, useRef, useState } from "react";
import Icon from "../../components/Icon/Icon";
import { Link } from "react-router-dom";
import { reviewCamera } from "../../api/admin";
import { createCamera, deleteCamera, updateCamera } from "../../api/cameras";
import { deleteSmartphone, getCatalogue, getSmartphoneById, mergeSmartphones, updateSmartphone } from "../../api/smartphones";
import { formatVideoMode, round } from "../../utils/format";
import { formatAperture, formatEquivalentFocal, slotLabel, cameraSlots } from "../../utils/camera";
import { formatPhotoSizes, singleSizeWarning } from "../../utils/photoResolutions";
import CameraForm from "./CameraForm";
import { SingleSizeWarning } from "./PhotoSizesEditor";
import PhoneDetailsForm from "./PhoneDetailsForm";
import { EmptyNote, LoadState, ReleaseDate, Section } from "./adminUi";
import { errorText, phoneName, useAdminData, useBusyIds, verifiedText } from "./adminUtils";

function cameraSummary(camera) {
  return [
    camera.resolutionMp && `${round(camera.resolutionMp)} MP sensor`,
    `photos: ${formatPhotoSizes(camera)}`,
    formatEquivalentFocal(camera) !== "—" && `${formatEquivalentFocal(camera)} eq.`,
    formatAperture(camera) !== "—" && formatAperture(camera),
    camera.sensorFormat && `${camera.sensorFormat}"`,
    camera.videoModes?.length > 0 && `${camera.videoModes.length} video ${camera.videoModes.length === 1 ? "mode" : "modes"}`,
  ].filter(Boolean).join(" · ");
}

function MergeBox({ phone, onMerged, notify }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(null);
  const [busy, setBusy] = useState(false);
  const [searching, setSearching] = useState(false);
  // Only the newest search may show its results: an older, slower answer is dropped.
  const lastSearch = useRef(0);

  async function search(event) {
    event.preventDefault();
    if (!query.trim()) return;

    const searchId = ++lastSearch.current;
    setSearching(true);

    try {
      const { data } = await getCatalogue({ q: query.trim() }, 10, { fresh: true });
      if (searchId === lastSearch.current) setResults(data.filter((item) => item.id !== phone.id));
    } catch (err) {
      if (searchId === lastSearch.current) notify(errorText(err, "Search failed."), "error");
    } finally {
      if (searchId === lastSearch.current) setSearching(false);
    }
  }

  async function merge(source) {
    const message =
      `Merge “${phoneName(source)}” into “${phoneName(phone)}”?\n\n` +
      "Its cameras, photos, videos, reviews, favourites and model codes move here, and the duplicate is deleted. This cannot be undone.";
    if (!window.confirm(message)) return;

    setBusy(true);

    try {
      await mergeSmartphones(phone.id, source.id);
      // a search still running would bring back the merged (deleted) phone
      lastSearch.current += 1;
      setSearching(false);
      setResults(null);
      setQuery("");
      onMerged(source);
    } catch (err) {
      notify(errorText(err, "Could not merge the phones."), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form className="admin-search" onSubmit={search}>
        <input
          className="ui-input"
          type="search"
          placeholder="Find the duplicate…"
          aria-label="Find the duplicate phone"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button type="submit" className="ui-btn" disabled={searching || busy}>
          <Icon name="search" /> {searching ? "Searching…" : "Search"}
        </button>
      </form>

      {results?.length === 0 && <EmptyNote>No other phones match.</EmptyNote>}

      {results?.length > 0 && (
        <ul className="admin-list">
          {results.map((item) => (
            <li key={item.id} className="admin-list-item">
              <div className="admin-list-main">
                <span className="admin-list-title">{phoneName(item)}</span>
                <div className="admin-meta">{item.verified ? verifiedText(item) : "Not verified"}</div>
              </div>
              <div className="ui-actions admin-list-actions">
                <ReleaseDate value={item.releaseDate} />
                <button type="button" className="ui-btn ui-btn-small" disabled={busy} onClick={() => merge(item)}>
                  <Icon name="merge" /> Merge into this phone
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default function PhoneEditor({ phoneId, isAdmin, notify, onClose, onChanged }) {
  const loadPhone = useCallback(() => getSmartphoneById(phoneId, { fresh: true }), [phoneId]);
  const { data: phone, loading, reloading, error, reload, setData } = useAdminData(loadPhone);
  // Camera ids being deleted, and "phone" while the phone itself is.
  const { isBusy, run } = useBusyIds();

  const [formVersion, setFormVersion] = useState(0);
  const [editingCameraId, setEditingCameraId] = useState(null);
  const [addingCamera, setAddingCamera] = useState(false);

  function changed() {
    reload();
    onChanged();
  }

  // The details form copies the phone into its own state when it mounts, so it is rebuilt only
  // once the saved phone has arrived (rebuilding it earlier would show, and later re-send, the old values).
  async function reloadDetailsForm() {
    try {
      const fresh = await getSmartphoneById(phoneId, { fresh: true });
      setData(fresh);
      setFormVersion((version) => version + 1);
    } catch (err) {
      console.error(err);
      reload();
    }
  }

  async function saveDetails(values) {
    await updateSmartphone(phone.id, values);
    notify(phone.verified ? "Phone saved." : "Phone saved and verified.");
    onChanged();
    await reloadDetailsForm();
  }

  async function saveCamera(camera, spec) {
    // Nothing edited: the backend refuses an empty update.
    if (Object.keys(spec).length === 0) {
      setEditingCameraId(null);
      return;
    }

    await updateCamera(camera.id, spec);
    setEditingCameraId(null);
    notify("Camera saved.");
    changed();
  }

  // Cameras are created as submissions; approve it straight away. If the approval fails, the
  // new submission is deleted again: left pending, it would make a retry fail as a duplicate.
  async function addCamera(spec) {
    const created = await createCamera(phone.id, spec);

    try {
      await reviewCamera(created.id, "approved");
    } catch (err) {
      // ALREADY_REVIEWED: someone else reviewed it in the meantime, so it is no longer an orphan.
      if (err.code !== "ALREADY_REVIEWED") {
        await deleteCamera(created.id).catch((cleanupErr) => console.error(cleanupErr));
      }
      throw err;
    }

    setAddingCamera(false);
    notify("Camera added.");
    changed();
  }

  function removeCamera(camera, label) {
    if (!window.confirm(`Delete the ${label} camera with all its sample photos and videos?`)) return;

    run(camera.id, async () => {
      try {
        const result = await deleteCamera(camera.id);
        notify(`Camera deleted (${result.deletedPhotos} photos, ${result.deletedVideos} videos removed).`);
        changed();
      } catch (err) {
        notify(errorText(err, "Could not delete the camera."), "error");
      }
    });
  }

  function removePhone() {
    const name = phoneName(phone);
    if (!window.confirm(`Delete ${name} with all its cameras, photos and videos? Reviews only about this phone are deleted too. This cannot be undone.`)) return;

    run("phone", async () => {
      try {
        await deleteSmartphone(phone.id);
        notify(`Deleted ${name}.`);
        onChanged();
        onClose();
      } catch (err) {
        notify(errorText(err, "Could not delete the phone."), "error");
      }
    });
  }

  function handleMerged(source) {
    notify(`Merged ${phoneName(source)} into ${phoneName(phone)}.`);
    onChanged();
    // the merged-in model codes have to show in the form, or the next save would drop them
    reloadDetailsForm();
  }

  const back = (
    <button type="button" className="ui-btn ui-btn-small" onClick={onClose}><Icon name="arrowLeft" /> All phones</button>
  );

  if (!phone) {
    return (
      <Section title="Phone" actions={back}>
        <LoadState loading={loading} reloading={reloading} error={error} errorMessage="Could not load the phone." />
      </Section>
    );
  }

  const slots = Object.entries(cameraSlots(phone.cameras));

  return (
    <>
      <Section
        title={phoneName(phone)}
        actions={
          <>
            <Link className="ui-btn ui-btn-small" to={`/phone/${phone.id}`}><Icon name="eye" /> View page</Link>
            {back}
          </>
        }
      >
        <p className="admin-meta admin-section-intro">
          {phone.verified ? (
            <span className="ui-badge">Verified</span>
          ) : (
            <span className="ui-badge admin-badge-warning">Not verified – saving verifies it</span>
          )}
          {" "}{phone.viewCount ?? 0} views · ID {phone.id}
        </p>

        <PhoneDetailsForm
          key={formVersion}
          phone={phone}
          submitLabel={phone.verified ? "Save" : "Save & verify"}
          onSubmit={saveDetails}
        />
      </Section>

      <Section
        title="Cameras"
        count={phone.cameras.length}
        actions={!addingCamera && (
          <button type="button" className="ui-btn ui-btn-small ui-btn-primary" onClick={() => setAddingCamera(true)}>
            <Icon name="plus" /> Add camera
          </button>
        )}
      >
        {addingCamera && (
          <div className="admin-panel-box">
            <CameraForm submitLabel="Add camera" onSubmit={addCamera} onCancel={() => setAddingCamera(false)} />
          </div>
        )}

        {slots.length === 0 && !addingCamera && <EmptyNote>No approved cameras yet.</EmptyNote>}

        <ul className="admin-list">
          {slots.map(([slot, camera]) => (
            <li key={camera.id} className="admin-list-item">
              {editingCameraId === camera.id ? (
                <div className="admin-list-main">
                  <h3 className="admin-camera-card-title">{slotLabel(slot)}</h3>
                  <CameraForm
                    camera={camera}
                    submitLabel="Save camera"
                    onSubmit={(spec) => saveCamera(camera, spec)}
                    onCancel={() => setEditingCameraId(null)}
                  />
                </div>
              ) : (
                <>
                  <div className="admin-list-main">
                    <span className="admin-list-title">{slotLabel(slot)}</span>
                    <div className="admin-meta">{cameraSummary(camera)}</div>
                    <SingleSizeWarning
                      warning={singleSizeWarning(camera.photoResolutionsMp || [], camera.resolutionMp, camera.activeResolutionMp)}
                      resolutionMp={camera.resolutionMp}
                    />
                    {camera.videoModes?.length > 0 && (
                      <div className="admin-meta">{camera.videoModes.map(formatVideoMode).join(", ")}</div>
                    )}
                  </div>
                  <div className="ui-actions admin-list-actions">
                    <button type="button" className="ui-btn ui-btn-small" disabled={isBusy(camera.id)} onClick={() => setEditingCameraId(camera.id)}>
                      <Icon name="edit" /> Edit
                    </button>
                    <button
                      type="button"
                      className="ui-btn ui-btn-small ui-btn-danger"
                      disabled={isBusy(camera.id)}
                      onClick={() => removeCamera(camera, slotLabel(slot))}
                    >
                      <Icon name="trash" /> Delete
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Merge a duplicate">
        <p className="admin-hint admin-section-intro">
          Found the same phone twice? Search for the duplicate and merge it into this one.
        </p>
        <MergeBox phone={phone} notify={notify} onMerged={handleMerged} />
      </Section>

      {isAdmin && (
        <Section title="Delete phone">
          <p className="admin-hint admin-section-intro">
            Removes the phone with its cameras, photos and videos. Comparison reviews stay; reviews only about this phone are deleted.
          </p>
          <button type="button" className="ui-btn ui-btn-danger" disabled={isBusy("phone")} onClick={removePhone}>
            <Icon name="trash" /> {isBusy("phone") ? "Deleting…" : `Delete ${phoneName(phone)}`}
          </button>
        </Section>
      )}
    </>
  );
}
