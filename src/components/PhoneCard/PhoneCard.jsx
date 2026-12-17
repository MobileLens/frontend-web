import { useState } from "react";
import { Link } from "react-router-dom";
import { addPhoneToCompare, MAX_COMPARE_PHONES, removePhoneFromCompare } from "../../api/compare";
import { prefetchSmartphone } from "../../api/smartphones";
import { useCompareList } from "../../utils/useCompareList";
import Icon from "../Icon/Icon";

// A phone's picture, or an outline phone when it has none or the image fails to load.
// size "large" (the phone's own page) uses the medium image, loads at once and sizes the outline.
export function PhoneImage({ phone, size = "thumb", alt = "" }) {
  const large = size === "large";
  // Kept per URL: a preview's thumbnail can give way to the full record's image.
  const [failedSrc, setFailedSrc] = useState(null);
  const [loadedSrc, setLoadedSrc] = useState(null);
  const src = large ? phone.imageMediumUrl || phone.imageUrl : phone.imageThumbUrl || phone.imageUrl;

  if (!src || failedSrc === src) {
    return (
      <svg className="phone-placeholder" viewBox="0 0 36 64" aria-hidden="true" {...(large && { width: 48, height: 64 })}>
        <rect x="1" y="1" width="34" height="62" rx="6" vectorEffect="non-scaling-stroke" />
        <line x1="14" y1="5.5" x2="22" y2="5.5" vectorEffect="non-scaling-stroke" />
      </svg>
    );
  }

  // No fade-in on the large one: hiding it while the medium image replaces the preview's would blink.
  return (
    <img
      src={src}
      alt={alt}
      loading={large ? undefined : "lazy"}
      decoding="async"
      className={large ? undefined : loadedSrc === src ? "is-loaded" : "is-loading"}
      onLoad={() => setLoadedSrc(src)}
      onError={() => setFailedSrc(src)}
    />
  );
}

// Adds a phone to the comparison or takes it out. `phone` needs id, modelName, brandName and an image.
export function CompareButton({ phone, className = "phone-card-action" }) {
  const list = useCompareList();
  const inCompare = list.some((item) => item.id === phone.id);
  const full = !inCompare && list.length >= MAX_COMPARE_PHONES;

  const label = inCompare
    ? `Remove ${phone.modelName} from comparison`
    : full
      ? `Comparison is full (${MAX_COMPARE_PHONES} phones)`
      : `Add ${phone.modelName} to comparison`;

  function handleClick() {
    if (inCompare) {
      removePhoneFromCompare(phone.id);
    } else {
      addPhoneToCompare({
        id: phone.id,
        modelName: phone.modelName,
        brandName: phone.brandName,
        imageUrl: phone.imageUrl,
        imageThumbUrl: phone.imageThumbUrl,
      });
    }
  }

  return (
    <button
      type="button"
      className={`${className} ${inCompare ? "is-active" : ""}`}
      title={label}
      aria-label={label}
      aria-pressed={inCompare}
      disabled={full}
      onClick={handleClick}
    >
      <Icon name={inCompare ? "check" : "compare"} />
    </button>
  );
}

// Marks a phone with published reviews (comparison reviews included); nothing when it has none or
// the list item carries no reviewCount.
export function ReviewBadge({ count, className = "" }) {
  if (!(count > 0)) {
    return null;
  }

  const label = `${count} published ${count === 1 ? "review" : "reviews"}`;

  return (
    <span className={`review-badge ${className}`} role="img" aria-label={label} title={label}>
      <Icon name="review" />
      {count}
    </span>
  );
}

// `phoneId` overrides `phone.id` (favourites list items carry `smartphoneId`). `action` adds a button.
export function PhoneCard({ phone, phoneId = phone.id, rank, meta, action }) {
  const identified = { ...phone, id: phoneId };

  return (
    <div className="phone-card">
      <div className="phone-card-actions">
        {action}
        <CompareButton phone={identified} />
      </div>

      <Link
        to={`/phone/${phoneId}`}
        state={{ preview: identified }}
        className="phone-card-link"
        onMouseEnter={() => prefetchSmartphone(phoneId)}
        onFocus={() => prefetchSmartphone(phoneId)}
      >
        <div className="phone-card-media">
          {rank && (
            <span className="phone-card-rank" aria-hidden="true">
              {String(rank).padStart(2, "0")}
            </span>
          )}
          <PhoneImage phone={phone} />
          <ReviewBadge count={phone.reviewCount} className="phone-card-reviews" />
        </div>

        <div className="phone-card-body">
          {phone.brandName && <span className="phone-brand">{phone.brandName}</span>}
          <span className="phone-card-model">{phone.modelName}</span>
          {meta && <span className="phone-card-meta">{meta}</span>}
        </div>
      </Link>
    </div>
  );
}

export function PhoneGridSkeleton({ count = 4, className = "phone-grid" }) {
  return (
    <ul className={className} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <li key={index}>
          <div className="phone-card">
            <div className="phone-card-media skeleton-area" />
            <div className="phone-card-body">
              <span className="skeleton skeleton-line-short" />
              <span className="skeleton skeleton-line" />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

// Placeholder while a lazily loaded page or its data arrives.
export function PageSkeleton() {
  return (
    <div className="page" aria-hidden="true">
      <div className="page-narrow skeleton-page">
        <span className="skeleton skeleton-title" />
        <span className="skeleton skeleton-line" />
        <span className="skeleton skeleton-line-short" />
        <span className="skeleton skeleton-block" />
      </div>
    </div>
  );
}
