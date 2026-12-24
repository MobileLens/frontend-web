import { useEffect, useState } from "react";
import Icon from "../../components/Icon/Icon";
import { uploadDeviceImage } from "../../api/admin";
import { getBrands } from "../../api/brands";
import { Field } from "./adminUi";
import { errorText } from "./adminUtils";
import { SOURCE_FIELDS, pictureSource, sourceProblem, sourceValues } from "./pictureSource";

const RELEASE_DATE = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;
// POST/PATCH /api/smartphones take at most 20 model codes.
const MAX_CODES = 20;
// The device-image upload takes photos up to 60 MB (PHOTO_MAX in the API's upload route).
const MAX_IMAGE_BYTES = 60 * 1024 * 1024;

// YYYY, YYYY-MM or YYYY-MM-DD with a real month and day (not 2024-13-45 or 2023-02-29).
function validReleaseDate(text) {
  const match = RELEASE_DATE.exec(text);
  if (!match) return false;

  const [year, month, day] = match.slice(1).map((part) => (part === undefined ? null : Number(part)));
  if (month !== null && (month < 1 || month > 12)) return false;
  if (day !== null) {
    // Day 0 of the next month is the last day of this one.
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    if (day < 1 || day > daysInMonth) return false;
  }
  return true;
}

function parseCodes(text) {
  return text.split(/[,\n]/).map((code) => code.trim()).filter(Boolean);
}

/**
 * Brand, model, release date, model codes and image of a phone (new or existing).
 * onSubmit({ brandId, modelName, releaseDate, buildModels, imageUrl?, imageSourceUrl?, imageAuthor?, imageLicence? })
 * may throw; `imageUrl` is only present when the image changed (a storage URL, or null to remove it), and the
 * source fields only when there is an image.
 */
export default function PhoneDetailsForm({ phone, submitLabel, onSubmit, onCancel }) {
  const [brands, setBrands] = useState([]);
  const [brandId, setBrandId] = useState(phone?.brandId || "");
  const [modelName, setModelName] = useState(phone?.modelName || "");
  const [releaseDate, setReleaseDate] = useState(phone?.releaseDate || "");
  const [codes, setCodes] = useState((phone?.buildModels || []).join(", "));
  const [image, setImage] = useState({ preview: phone?.imageThumbUrl || phone?.imageUrl || null, changed: false, value: null });

  const [source, setSource] = useState(() => pictureSource(phone));

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let ignore = false;

    getBrands().then(
      (data) => {
        if (!ignore) setBrands(data);
      },
      (err) => {
        console.error(err);
        if (!ignore) setError("Could not load brands.");
      },
    );

    return () => {
      ignore = true;
    };
  }, []);

  async function handleImage(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;

    if (file.size > MAX_IMAGE_BYTES) {
      setError("The image is larger than 60 MB.");
      return;
    }

    setUploading(true);
    setError("");

    try {
      const uploaded = await uploadDeviceImage(file);
      setImage({ preview: uploaded.imageThumbUrl || uploaded.url, changed: true, value: uploaded.storageUrl });
      // They described the picture this one replaces. A second upload before saving keeps what was just typed.
      if (!image.changed) setSource(pictureSource());
    } catch (err) {
      setError(errorText(err, "Could not upload the image."));
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (!brandId) return setError("Choose a brand.");
    if (!modelName.trim()) return setError("Enter the model name.");
    if (releaseDate.trim() && !validReleaseDate(releaseDate.trim())) {
      return setError("Release date must be a real date as YYYY, YYYY-MM or YYYY-MM-DD.");
    }

    const buildModels = parseCodes(codes);
    if (buildModels.length > MAX_CODES) {
      return setError(`Enter at most ${MAX_CODES} model codes (now ${buildModels.length}).`);
    }

    if (image.preview) {
      const problem = sourceProblem(source, { newPicture: image.changed });
      if (problem) return setError(problem);
    }

    const values = {
      brandId,
      modelName: modelName.trim(),
      releaseDate: releaseDate.trim() || null,
      buildModels,
    };
    if (image.changed) values.imageUrl = image.value;
    if (image.preview) Object.assign(values, sourceValues(source));

    setSaving(true);
    setError("");

    try {
      await onSubmit(values);
    } catch (err) {
      setError(errorText(err, "Could not save the phone."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="ui-form" onSubmit={handleSubmit}>
      <div className="admin-form-grid">
        <Field label="Brand">
          <select className="ui-select" value={brandId} onChange={(event) => setBrandId(event.target.value)}>
            <option value="">Choose…</option>
            {brands.map((brand) => (
              <option key={brand.id} value={brand.id}>{brand.name}</option>
            ))}
          </select>
        </Field>

        <Field label="Model name">
          <input className="ui-input" value={modelName} maxLength={128} onChange={(event) => setModelName(event.target.value)} />
        </Field>

        <Field label="Release date" hint="YYYY, YYYY-MM or YYYY-MM-DD">
          <input className="ui-input" value={releaseDate} onChange={(event) => setReleaseDate(event.target.value)} />
        </Field>

        <Field label="Model codes" hint="Comma-separated, e.g. SM-S928B, SM-S928U (max 20)">
          <input className="ui-input" value={codes} onChange={(event) => setCodes(event.target.value)} />
        </Field>
      </div>

      <div className="ui-field">
        <span className="ui-label">Image</span>
        <div className="admin-image-field">
          {image.preview ? (
            <img className="admin-image-preview" src={image.preview} alt="" />
          ) : (
            <span className="admin-image-preview admin-image-empty">No image</span>
          )}
          <div className="ui-actions">
            <label className="ui-btn ui-btn-small">
              {uploading ? "Uploading…" : image.preview ? "Replace image" : "Upload image"}
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden disabled={uploading || saving} onChange={handleImage} />
            </label>
            {image.preview && (
              // Not during an upload: the finished upload would bring the removed image back.
              <button
                type="button"
                className="ui-btn ui-btn-small"
                disabled={uploading || saving}
                onClick={() => {
                  setImage({ preview: null, changed: true, value: null });
                  setSource(pictureSource());
                }}
              >
                <Icon name="trash" /> Remove image
              </button>
            )}
          </div>
        </div>
      </div>

      {image.preview && (
        <div className="admin-form-grid">
          {SOURCE_FIELDS.map(({ key, label, hint, max }) => (
            <Field key={key} label={label} hint={hint}>
              <input
                className="ui-input"
                type={key === "imageSourceUrl" ? "url" : "text"}
                value={source[key]}
                maxLength={max}
                onChange={(event) => setSource((prev) => ({ ...prev, [key]: event.target.value }))}
              />
            </Field>
          ))}
        </div>
      )}

      {error && <p className="ui-alert ui-alert-error" role="alert">{error}</p>}

      <div className="ui-actions">
        <button type="submit" className="ui-btn ui-btn-primary" disabled={saving || uploading}>
          <Icon name="save" /> {saving ? "Saving…" : submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="ui-btn" onClick={onCancel} disabled={saving}><Icon name="close" /> Cancel</button>
        )}
      </div>
    </form>
  );
}
