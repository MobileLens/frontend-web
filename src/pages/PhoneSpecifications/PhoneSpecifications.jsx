import { useEffect, useState } from "react";
import { useLocation, useParams, Link } from "react-router-dom";

import {
  getSmartphoneById,
  peekSmartphone,
  recordSmartphoneView,
} from "../../api/smartphones";
import {
  addPhoneToCompare,
  removePhoneFromCompare,
} from "../../api/compare";
import { addFavorite, getFavorites, removeFavorite } from "../../api/favorites";
import { getReviewsBySmartphoneId } from "../../api/reviews";
import ContentMenu from "../../components/ContentMenu/ContentMenu";
import CameraSpecs from "../../components/CameraSpecs/CameraSpecs";
import Icon from "../../components/Icon/Icon";
import { PhoneImage } from "../../components/PhoneCard/PhoneCard";
import PhotoViewer from "../../components/PhotoViewer/PhotoViewer";
import { openInViewer } from "../../components/PhotoViewer/openInViewer";
import { useAuth } from "../../context/useAuth";
import { notFoundMeta, phoneMeta } from "../../seo/meta";
import { useDocumentMeta } from "../../seo/useDocumentMeta";
import { recordRecentPhone } from "../../utils/recentPhones";
import { loadError } from "../../utils/requestErrors";
import { shotCameras } from "../../utils/shotDetails";
import { formatEquivalentFocal, sortCameras } from "../../utils/camera";
import {
  formatReleaseDate,
  formatViews,
  photoCameraLabel,
  photoCaption,
} from "../../utils/format";
import { useCompareList } from "../../utils/useCompareList";
import { usePagedPhotos } from "../../utils/usePagedPhotos";
import "./PhoneSpecifications.css";

const PHOTOS_PER_PAGE = 12;
const PHONE_ACTIONS = { report: true, block: false };

const LENS_NAMES = { wide: "Wide", ultrawide: "Ultra-wide", tele: "Telephoto", macro: "Macro", other: "Other" };

function lensTabName(camera) {
  const name = LENS_NAMES[camera.type] || "Camera";
  if (camera.facing === "front") return camera.type === "wide" ? "Front" : `Front ${name}`;
  return name;
}

function SamplePhotos({ phoneId, cameras }) {
  const [viewerIndex, setViewerIndex] = useState(null);
  const [uploaderBlocked, setUploaderBlocked] = useState(false);
  const { photos, total, loading, error, hasMore, showMore, viewerLoadMore } =
    usePagedPhotos(phoneId, PHOTOS_PER_PAGE);

  return (
    <section className="phone-section">
      {viewerIndex !== null && (
        <PhotoViewer
          photos={photos}
          initialIndex={viewerIndex}
          total={total}
          onLoadMore={viewerLoadMore}
          loadingMore={loading}
          cameras={shotCameras(cameras)}
          onUploaderBlocked={() => {
            setViewerIndex(null);
            setUploaderBlocked(true);
          }}
          onClose={() => setViewerIndex(null)}
        />
      )}

      <h2 className="phone-section-title">
        Sample Photos {total > 0 && <span className="section-count">{total}</span>}
      </h2>

      {uploaderBlocked && (
        <p className="ui-alert ui-alert-success photo-notice" role="status">
          Uploader blocked. You won&apos;t see their photos. <Link to="/account" className="text-link">Blocked users</Link>
        </p>
      )}

      {error && (
        <p className="section-empty section-error">
          {photos.length > 0 ? "Could not load more sample photos." : "Could not load sample photos."}
        </p>
      )}

      {!error && !loading && photos.length === 0 && (
        <p className="section-empty">No verified sample photos yet.</p>
      )}

      {photos.length > 0 && (
        <ul className="photo-grid">
          {photos.map((photo, index) => {
            const caption = photoCaption(photo);

            return (
              <li key={photo.id}>
                <a
                  href={photo.url}
                  target="_blank"
                  rel="noreferrer"
                  className="photo-tile"
                  onClick={(event) => openInViewer(event, () => setViewerIndex(index))}
                >
                  <img src={photo.thumbUrl || photo.url} alt="" loading="lazy" decoding="async" />
                </a>
                <div className="photo-meta">
                  <span className="photo-camera">
                    {photoCameraLabel(photo)}
                  </span>
                  {caption && <span>{caption}</span>}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {loading && photos.length === 0 && (
        <ul className="photo-grid" aria-hidden="true">
          {Array.from({ length: 4 }, (_, index) => (
            <li key={index}><span className="photo-tile skeleton-area" /></li>
          ))}
        </ul>
      )}

      {hasMore && (
        <button type="button" className="ui-btn ui-btn-small photo-more" disabled={loading} onClick={showMore}>
          <Icon name="camera" /> {loading ? "Loading…" : error ? "Try again" : "Show more photos"}
        </button>
      )}
    </section>
  );
}

function FavoriteButton({ phoneId }) {
  // null until the favourites load: a click before then could add a phone that is already in them.
  const [isFavorite, setIsFavorite] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let ignore = false;

    getFavorites().then(
      (favorites) => {
        if (!ignore) setIsFavorite(favorites.some((item) => item.smartphoneId === phoneId));
      },
      (err) => {
        console.error(err);
        if (!ignore) setLoadFailed(true);
      },
    );

    return () => {
      ignore = true;
    };
  }, [phoneId, loadAttempt]);

  async function toggle() {
    // The favourites couldn't be read: the button retries that instead of guessing.
    if (loadFailed) {
      setLoadFailed(false);
      setLoadAttempt((attempt) => attempt + 1);
      return;
    }

    setBusy(true);
    setError(false);

    try {
      if (isFavorite) {
        await removeFavorite(phoneId);
      } else {
        await addFavorite(phoneId);
      }
      setIsFavorite(!isFavorite);
    } catch (err) {
      console.error(err);
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  const loading = isFavorite === null && !loadFailed;
  let label = isFavorite ? "In favorites" : "Add to favorites";
  if (loading) label = "Favorites";
  if (error || loadFailed) label = "Try again";

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy || loading}
      aria-busy={loading || undefined}
      className={`ui-btn ${isFavorite ? "ui-btn-active" : ""}`}
      aria-pressed={isFavorite === null ? undefined : isFavorite}
      title={loadFailed ? "Could not load your favorites. Try again." : error ? "Could not update favorites. Try again." : undefined}
    >
      <Icon name="heart" />
      {label}
    </button>
  );
}

// A row of tabs so any lens is one click away, however many the phone has.
function LensBrowser({ cameras }) {
  // Opens on the main lens, wherever it falls in the row.
  const [selectedId, setSelectedId] = useState(
    () => (cameras.find((camera) => camera.facing === "back" && camera.type === "wide") || cameras[0])?.id
  );
  // Which way the specs slide in: from the side of the tab just picked.
  const [direction, setDirection] = useState(null);
  const selected = cameras.find((camera) => camera.id === selectedId) || cameras[0];

  function selectLens(camera) {
    if (camera.id === selected.id) return;
    setDirection(cameras.indexOf(camera) > cameras.indexOf(selected) ? "next" : "prev");
    setSelectedId(camera.id);
  }

  // Chart labels: the lens name, numbered when two lenses share it ("Telephoto", "Telephoto 2").
  const lensLabel = (camera) => {
    const name = lensTabName(camera);
    const same = cameras.filter((item) => lensTabName(item) === name);
    const position = same.indexOf(camera);
    return position > 0 ? `${name} ${position + 1}` : name;
  };

  if (!selected) {
    return <p className="section-empty">No camera information available.</p>;
  }

  return (
    <>
      {cameras.length > 1 && (
        <div className="lens-tabs" role="group" aria-label="Lens">
          {cameras.map((camera) => (
            <button
              key={camera.id}
              type="button"
              className={`lens-tab ${camera.id === selected.id ? "is-active" : ""}`}
              aria-pressed={camera.id === selected.id}
              onClick={() => selectLens(camera)}
            >
              <span className="lens-tab-name">{lensTabName(camera)}</span>
              <span className="lens-tab-focal">{formatEquivalentFocal(camera)}</span>
            </button>
          ))}
        </div>
      )}

      <div key={selected.id} className={direction ? `lens-panel lens-panel-${direction}` : undefined}>
        <CameraSpecs camera={selected} cameras={cameras} lensLabel={lensLabel} />
      </div>
    </>
  );
}

function SpecsSkeleton() {
  return (
    <section className="phone-section" aria-hidden="true">
      <span className="skeleton skeleton-line-short" />
      <div className="phone-skeleton-grid">
        {Array.from({ length: 6 }, (_, index) => (
          <span key={index} className="skeleton phone-skeleton-tile" />
        ))}
      </div>
    </section>
  );
}

function PhoneDetails({ phoneId }) {
  const location = useLocation();
  const { signedIn } = useAuth();

  // Details already loaded (back navigation, hover), otherwise what the previous list knew.
  const [phone, setPhone] = useState(() => peekSmartphone(phoneId) ?? null);
  const [error, setError] = useState("");
  const preview = location.state?.preview?.id === phoneId ? location.state.preview : null;

  const inCompare = useCompareList().some((item) => item.id === phoneId);
  const [compareMessage, setCompareMessage] = useState("");

  useEffect(() => {
    let ignore = false;

    getSmartphoneById(phoneId).then(
      (data) => {
        if (!ignore) setPhone(data);
      },
      (err) => {
        console.error(err);
        if (!ignore) setError(err.status === 404 ? "Phone not found." : loadError(err, "Could not load phone information."));
      },
    );

    return () => {
      ignore = true;
    };
  }, [phoneId]);

  useEffect(() => {
    recordSmartphoneView(phoneId).catch((err) => console.error(err));
  }, [phoneId]);

  // Published reviews mentioning the phone, comparison ones included: the same request as the
  // reviews page's, so opening it next is instant. null while loading or when it failed.
  const [reviewCount, setReviewCount] = useState({ phoneId: null, count: null });

  useEffect(() => {
    let ignore = false;

    getReviewsBySmartphoneId(phoneId).then(
      (reviews) => {
        if (!ignore) setReviewCount({ phoneId, count: reviews.length });
      },
      (err) => console.error(err),
    );

    return () => {
      ignore = true;
    };
  }, [phoneId]);

  const reviews = reviewCount.phoneId === phoneId ? reviewCount.count : null;

  // For the compare picker's "Recently viewed" tab.
  useEffect(() => {
    if (phone?.id === phoneId) recordRecentPhone(phone);
  }, [phone, phoneId]);

  const shown = phone || preview;

  // A missing phone is kept out of search results; a failed request isn't, the phone may well exist.
  useDocumentMeta(
    error === "Phone not found." ? notFoundMeta(`/phone/${phoneId}`, error.slice(0, -1)) : phone && phoneMeta(phone),
  );

  function handleAddToCompare() {
    const result = addPhoneToCompare({
      id: phoneId,
      modelName: shown.modelName,
      brandName: shown.brandName,
      imageUrl: shown.imageUrl,
      imageThumbUrl: shown.imageThumbUrl,
    });

    setCompareMessage(
      result.reason === "limit" ? "You already have 4 phones in comparison. Remove one first." : ""
    );
  }

  function handleRemoveFromCompare() {
    removePhoneFromCompare(phoneId);
    setCompareMessage("");
  }

  if (error) {
    return (
      <main className="phone-details-page">
        <p className="status-message page-status-error">{error}</p>
        <p className="status-message"><Link to="/browse" className="text-link">Back to catalogue</Link></p>
      </main>
    );
  }

  return (
    <main className="phone-details-page">
      <Link to="/browse" className="phone-back-btn">
        <Icon name="arrowLeft" /> Back to catalogue
      </Link>

      {shown ? (
        <div className="phone-header-card">
          <div className="phone-image-wrapper">
            <PhoneImage phone={shown} size="large" alt={shown.modelName} />
          </div>

          <div className="phone-info-content">
            <span className="meta-label">{shown.brandName || "Brand"}</span>
            <h1 className="phone-title">{shown.modelName}</h1>

            <p className="phone-subline">
              {shown.releaseDate && <>Released {formatReleaseDate(shown.releaseDate)} · </>}
              {/* a list's preview may not carry the count; the full record soon will */}
              {typeof shown.viewCount === "number" && <>{formatViews(shown.viewCount)} · </>}
              <span className={`ui-badge ${shown.verified ? "" : "phone-badge-muted"}`}>
                {shown.verified ? "Verified" : "Not verified"}
              </span>
            </p>

            {phone?.buildModels?.length > 0 && (
              <p className="phone-subline phone-codes">Model codes: {phone.buildModels.join(", ")}</p>
            )}

            <div className="phone-actions">
              {signedIn ? (
                <FavoriteButton phoneId={phoneId} />
              ) : (
                <Link to="/login" className="ui-btn" title="Log in to save favorites">
                  <Icon name="heart" /> Log in to save
                </Link>
              )}

              {inCompare ? (
                <>
                  <Link to="/compare" className="ui-btn ui-btn-primary"><Icon name="compare" /> Open comparison</Link>
                  <button type="button" onClick={handleRemoveFromCompare} className="ui-btn ui-btn-danger">
                    <Icon name="close" /> Remove from compare
                  </button>
                </>
              ) : (
                <button type="button" onClick={handleAddToCompare} className="ui-btn ui-btn-primary">
                  <Icon name="plus" /> Add to compare
                </button>
              )}

              <Link
                to={`/phone/${phoneId}/reviews`}
                className="ui-btn"
                aria-label={reviews > 0 ? `Reviews: ${reviews} published` : undefined}
              >
                <Icon name="comment" />
                {reviews === 0 ? "No reviews yet" : "Reviews"}
                {reviews > 0 && <span className="phone-review-count">{reviews}</span>}
              </Link>

              <ContentMenu actions={PHONE_ACTIONS} target={{ type: "phone", id: phoneId }} buttonClass="ui-btn" />
            </div>

            {compareMessage && <p className="compare-alert">{compareMessage}</p>}
          </div>
        </div>
      ) : (
        <div className="phone-header-card" aria-hidden="true">
          <span className="phone-image-wrapper skeleton-area" />
          <div className="phone-info-content">
            <span className="skeleton skeleton-line-short" />
            <span className="skeleton skeleton-title" />
            <span className="skeleton skeleton-line" />
          </div>
        </div>
      )}

      {phone ? (
        <section className="phone-section" aria-labelledby="phone-camera-specs">
          <h2 id="phone-camera-specs" className="phone-section-title">Camera specs</h2>
          <LensBrowser cameras={sortCameras(phone.cameras || [])} />
        </section>
      ) : (
        <SpecsSkeleton />
      )}

      <SamplePhotos phoneId={phoneId} cameras={phone?.cameras} />
    </main>
  );
}

// A new phone starts with a clean page state.
function PhoneSpecifications() {
  const { phoneId } = useParams();
  return <PhoneDetails key={phoneId} phoneId={phoneId} />;
}

export default PhoneSpecifications;
