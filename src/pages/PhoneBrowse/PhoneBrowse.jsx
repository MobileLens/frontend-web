import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getBrands } from "../../api/brands";
import { SEARCH_MAX, getCatalogueFacets, peekCatalogueSearch, prefetchSmartphone, searchCatalogue } from "../../api/smartphones";
import Icon from "../../components/Icon/Icon";
import { CompareButton, PhoneCard, PhoneGridSkeleton, PhoneImage } from "../../components/PhoneCard/PhoneCard";
import { SegmentedSwitch } from "../../components/ThemeSwitch/ThemeSwitch";
import {
  EMPTY_FILTER,
  FILTER_PRESETS,
  LENS_LABELS,
  OPTIONAL_LENSES,
  SORT_OPTIONS,
  STABILISATION_OPTIONS,
  apertureLabel,
  bounds,
  decodeFilter,
  encodeFilter,
  everyLensVideoValues,
  filterChips,
  focalLabel,
  isPresetActive,
  lensValues,
  resolutionLabel,
  searchBody,
  sensorLabel,
  togglePreset,
  videoSummary,
  videoWidthLabel,
  withVideoWidth,
} from "../../utils/catalogueFilter";
import { formatReleaseDate, phoneViews } from "../../utils/format";
import { loadError } from "../../utils/requestErrors";
import { StopRangeSlider, StopSlider } from "./FilterSliders";
import "./PhoneBrowse.css";

const PAGE_SIZE = 24;
// Filters apply on their own once a control stops changing (a slider being dragged, say)
const APPLY_DELAY_MS = 250;
const FIRST_RELEASE_YEAR = 2010;
// Past this many brands the list gets a search field
const BRAND_SEARCH_FROM = 8;

// Oldest first, as the slider runs
const RELEASE_YEARS = Array.from(
  { length: new Date().getFullYear() - FIRST_RELEASE_YEAR + 2 },
  (_, index) => FIRST_RELEASE_YEAR + index,
);

const ANY = "Any";

// Grid of cards or list of rows; a preference of this browser, so not part of the URL.
const VIEW_STORAGE_KEY = "catalogueView";
const VIEWS = ["grid", "list"];
const VIEW_LABELS = { grid: "Grid", list: "List" };

function readView() {
  try {
    return localStorage.getItem(VIEW_STORAGE_KEY) === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
}

function storeView(view) {
  try {
    if (view === "grid") {
      localStorage.removeItem(VIEW_STORAGE_KEY);
    } else {
      localStorage.setItem(VIEW_STORAGE_KEY, view);
    }
  } catch {
    // private mode: the choice lasts until the page is reloaded
  }
}

// One phone in the list view: what the card shows, on one line, with the full release date.
function PhoneListRow({ phone, sort }) {
  return (
    <div className="catalog-row">
      <Link
        to={`/phone/${phone.id}`}
        state={{ preview: phone }}
        className="catalog-row-link"
        onMouseEnter={() => prefetchSmartphone(phone.id)}
        onFocus={() => prefetchSmartphone(phone.id)}
      >
        <span className="catalog-row-thumb">
          <PhoneImage phone={phone} />
        </span>

        <span className="catalog-row-name">
          {phone.brandName && <span className="phone-brand">{phone.brandName}</span>}
          <span className="catalog-row-model">
            {phone.modelName}
            {phone.verified === false && <span className="catalog-row-tag">Unverified</span>}
          </span>
        </span>

        <span className="catalog-row-meta">
          {phone.releaseDate && (
            <time className="catalog-row-date" dateTime={phone.releaseDate}>{formatReleaseDate(phone.releaseDate)}</time>
          )}
          <span className="catalog-row-views">{phoneViews(phone, sort)}</span>
        </span>
      </Link>
      <CompareButton phone={phone} />
    </div>
  );
}

function PhoneListSkeleton({ count = 8 }) {
  return (
    <ul className="catalog-list" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <li key={index}>
          <div className="catalog-row">
            <div className="catalog-row-link">
              <span className="catalog-row-thumb" />
              <span className="catalog-row-name">
                <span className="skeleton skeleton-line-short" />
                <span className="skeleton skeleton-line" />
              </span>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

// The ?page= param as a whole page number; anything else (2.5, abc, 0) means the first page.
function parsePage(text) {
  const page = Number(text);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

function Toggle({ label, checked, onChange }) {
  return (
    <label className="fp-toggle">
      <span>{label}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

function Capsule({ selected, onClick, children }) {
  return (
    <button type="button" className={`fp-capsule ${selected ? "is-selected" : ""}`} aria-pressed={selected} onClick={onClick}>
      {children}
    </button>
  );
}

// A native select drawn as the site's controls, with its own chevron.
function Select({ label, value, onChange, children }) {
  return (
    <span className="fp-select">
      <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>
        {children}
      </select>
      <Icon name="chevronDown" />
    </span>
  );
}

// "≥ value" on a scale of minimums that starts at Any.
function MinimumSlider({ title, values, value, format, label = format, onChange }) {
  const index = values.indexOf(value);
  return (
    <StopSlider
      title={title}
      labels={[ANY, ...values.map(label)]}
      selected={index + 1}
      valueText={value != null ? `≥ ${format(value)}` : ANY}
      onSelect={(stop) => onChange(stop > 0 ? values[stop - 1] : null)}
    />
  );
}

function VideoSliders({ value = {}, values, onChange }) {
  return (
    <>
      <MinimumSlider
        title="Video resolution"
        values={values.widths}
        value={value.width}
        format={videoWidthLabel}
        onChange={(width) => onChange(withVideoWidth(value, width, values))}
      />
      <MinimumSlider
        title="Frame rate"
        values={values.frameRates(value.width)}
        value={value.fps}
        format={(fps) => `${fps} fps`}
        label={String}
        onChange={(fps) => onChange({ ...value, fps })}
      />
    </>
  );
}

function FocalSlider({ value, values, onChange }) {
  return (
    <StopRangeSlider
      title="Focal length"
      stops={values.focals}
      start={value.focalMin}
      end={value.focalMax}
      valueText={bounds(value.focalMin, value.focalMax, focalLabel) ?? ANY}
      startLabel={focalLabel(values.focals[0])}
      endLabel={focalLabel(values.focals.at(-1))}
      onChange={(focalMin, focalMax) => onChange({ ...value, focalMin, focalMax })}
    />
  );
}

function ApertureSlider({ value, values, onChange }) {
  return (
    <StopRangeSlider
      title="Aperture"
      stops={values.apertures}
      start={value.apertureMin}
      end={value.apertureMax}
      valueText={bounds(value.apertureMin, value.apertureMax, apertureLabel, { below: "up to ", above: "from " }) ?? ANY}
      startLabel={apertureLabel(values.apertures[0])}
      endLabel={apertureLabel(values.apertures.at(-1))}
      onChange={(apertureMin, apertureMax) => onChange({ ...value, apertureMin, apertureMax })}
    />
  );
}

// From the largest sensor (the smallest denominator) on the left to the smallest on the right.
// sensorTo is the largest sensor allowed, so it's the left handle.
function SensorSlider({ value, values, onChange }) {
  const stops = [...values.sensors].sort((a, b) => a - b);
  const { sensorFrom, sensorTo } = value;
  // Both ends named in the slider's order, largest first
  const valueText = sensorFrom != null && sensorTo != null && sensorFrom !== sensorTo
    ? `${sensorLabel(sensorTo)}–${sensorLabel(sensorFrom)}`
    : bounds(sensorFrom, sensorTo, sensorLabel);

  return (
    <StopRangeSlider
      title="Sensor size"
      stops={stops}
      start={sensorTo}
      end={sensorFrom}
      valueText={valueText ?? ANY}
      startLabel={sensorLabel(stops[0])}
      endLabel={sensorLabel(stops.at(-1))}
      onChange={(largest, smallest) => onChange({ ...value, sensorTo: largest, sensorFrom: smallest })}
    />
  );
}

function ResolutionSlider({ value, values, onChange }) {
  return (
    <StopRangeSlider
      title="Resolution"
      stops={values.resolutions}
      start={value.resolutionMin}
      end={value.resolutionMax}
      valueText={bounds(value.resolutionMin, value.resolutionMax, resolutionLabel) ?? ANY}
      startLabel={resolutionLabel(values.resolutions[0])}
      endLabel={resolutionLabel(values.resolutions.at(-1))}
      onChange={(resolutionMin, resolutionMax) => onChange({ ...value, resolutionMin, resolutionMax })}
    />
  );
}

// The lens conditions of one type, as the Android app groups them: optics, stabilisation, video.
function LensConditions({ lens, value, values, onChange }) {
  function toggleStabilisation(option) {
    const current = value.ois || [];
    onChange({
      ...value,
      ois: current.includes(option) ? current.filter((item) => item !== option) : [...current, option],
    });
  }

  return (
    <div className="fp-lens-conditions">
      <div className="fp-group">
        <FocalSlider value={value} values={values} onChange={onChange} />
        <ApertureSlider value={value} values={values} onChange={onChange} />
        <SensorSlider value={value} values={values} onChange={onChange} />
        <ResolutionSlider value={value} values={values} onChange={onChange} />
      </div>

      <div className="fp-group fp-group-tight">
        <span className="fs-title">Stabilisation</span>
        <div className="fp-capsules">
          {STABILISATION_OPTIONS.map((option) => (
            <Capsule key={option.value} selected={(value.ois || []).includes(option.value)} onClick={() => toggleStabilisation(option.value)}>
              {option.label}
            </Capsule>
          ))}
        </div>
      </div>

      <div className="fp-group">
        <VideoSliders value={value.video} values={values.video} onChange={(video) => onChange({ ...value, video })} />
      </div>

      {lens === "wide" && (
        <div className="fp-group">
          <Toggle label="Variable aperture" checked={Boolean(value.variable)} onChange={(variable) => onChange({ ...value, variable })} />
        </div>
      )}
    </div>
  );
}

/**
 * A section of the panel that folds away under its title. Folded, the number beside the title
 * still says how many of its filters are on.
 */
function Section({ title, badge = 0, defaultOpen = true, children }) {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();

  return (
    <section className={`fp-section ${open ? "is-open" : ""}`}>
      <h3 className="fp-section-heading">
        <button type="button" className="fp-section-toggle" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((value) => !value)}>
          <span className="fp-section-title">
            {title}
            {badge > 0 && <span className="fp-count">{badge}</span>}
          </span>
          <Icon name="chevronDown" />
        </button>
      </h3>
      <div className="fp-section-fold" id={bodyId} inert={!open}>
        <div className="fp-section-clip">
          <div className="fp-section-body">{children}</div>
        </div>
      </div>
    </section>
  );
}

/**
 * One row that opens to more controls, as Android's "Video on every rear camera": folded, the
 * choice shows under its title.
 */
function FoldRow({ title, summary, children }) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();

  return (
    <div className={`fp-fold ${open ? "is-open" : ""}`}>
      <button type="button" className="fp-fold-toggle" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((value) => !value)}>
        <span className="fp-fold-text">
          <span className="fs-title">{title}</span>
          {!open && summary && <span className="fp-fold-summary">{summary}</span>}
        </span>
        <Icon name="chevronDown" />
      </button>
      {open && (
        <div className="fp-fold-body" id={bodyId}>
          {children}
        </div>
      )}
    </div>
  );
}

// A checklist that stays the same height however many brands there are: it scrolls, and past a
// few brands a search field narrows it down.
function BrandPicker({ brands, selected, onToggle }) {
  const [search, setSearch] = useState("");
  const needle = search.trim().toLowerCase();
  const shown = needle ? brands.filter((brand) => brand.name.toLowerCase().includes(needle)) : brands;

  return (
    <div className="fp-brands">
      {brands.length > BRAND_SEARCH_FROM && (
        <span className="fp-brand-search">
          <Icon name="search" />
          <input
            type="search"
            placeholder="Search brands"
            aria-label="Search brands"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </span>
      )}
      {shown.length > 0 ? (
        <ul className="fp-brand-list" aria-label="Brands">
          {shown.map((brand) => (
            <li key={brand.id}>
              <label className="fp-brand">
                <input type="checkbox" checked={selected.includes(brand.id)} onChange={() => onToggle(brand.id)} />
                <span>{brand.name}</span>
              </label>
            </li>
          ))}
        </ul>
      ) : (
        <p className="fp-empty">No brand matches “{search.trim()}”.</p>
      )}
    </div>
  );
}


// Every lens type the Lenses chips offer, in the Android app's order (FilterLensTypes).
const LENS_TYPES = ["wide", ...OPTIONAL_LENSES];

// The wide lens every phone has: picking its chip only opens its conditions, so it counts as
// picked while it carries a condition object, even an empty one.
const isLensPicked = (filter, lens) => (lens === "wide" ? filter.lens.wide !== undefined : filter.lenses.includes(lens));

// Which section each active filter's chip belongs to, for the numbers beside the section titles.
function sectionCounts(filter) {
  const counts = { phone: 0, rear: 0, front: 0 };
  for (const chip of filterChips(filter, new Map())) {
    if (/^(brand-|all$|from$|to$)/.test(chip.key)) counts.phone += 1;
    else if (/^(front|twoFront)$/.test(chip.key)) counts.front += 1;
    else counts.rear += 1;
  }
  return counts;
}

/**
 * Every change applies on its own, a moment after the last one, so a slider being dragged sends one
 * search. A change from outside (a chip removed under the results) replaces the panel's copy.
 * The sections follow the Android app's filter sheet: presets, phone, rear cameras, front cameras.
 */
function FilterPanel({ filter, filterText, sort, brands, total, onSort, onApply, onShowResults }) {
  const [draft, setDraft] = useState(filter);
  const [syncedText, setSyncedText] = useState(filterText);
  const [selectedLens, setSelectedLens] = useState(null);
  // Which way the lens conditions slide in: from the side of the tab just picked
  const [lensDirection, setLensDirection] = useState(null);
  const [facets, setFacets] = useState({});

  if (filterText !== syncedText) {
    setSyncedText(filterText);
    if (encodeFilter(draft) !== filterText) setDraft(filter);
  }

  const verifiedOnly = !draft.allPhones;
  const currentFacets = facets[verifiedOnly];
  const draftText = encodeFilter(draft);

  const applyRef = useRef(onApply);
  useEffect(() => {
    applyRef.current = onApply;
  });

  useEffect(() => {
    if (draftText === filterText) return undefined;
    const timer = setTimeout(() => applyRef.current(draftText), APPLY_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draftText, filterText]);

  useEffect(() => {
    let ignore = false;

    getCatalogueFacets(verifiedOnly).then(
      (data) => {
        if (!ignore) setFacets((prev) => ({ ...prev, [verifiedOnly]: data }));
      },
      (err) => console.error(err),
    );

    return () => {
      ignore = true;
    };
  }, [verifiedOnly]);

  const pickedLenses = LENS_TYPES.filter((item) => isLensPicked(draft, item));
  const lens = pickedLenses.includes(selectedLens) ? selectedLens : pickedLenses[0];

  function patch(changes) {
    setDraft((prev) => ({ ...prev, ...changes }));
  }

  function toggleBrand(id) {
    setDraft((prev) => ({
      ...prev,
      brands: prev.brands.includes(id) ? prev.brands.filter((item) => item !== id) : [...prev.brands, id],
    }));
  }

  function showLens(item) {
    if (item === lens) return;
    setLensDirection(lens && LENS_TYPES.indexOf(item) < LENS_TYPES.indexOf(lens) ? "prev" : "next");
    setSelectedLens(item);
  }

  function toggleLens(item) {
    if (isLensPicked(draft, item)) {
      const rest = { ...draft.lens };
      delete rest[item];
      patch({ lenses: draft.lenses.filter((other) => other !== item), lens: rest });
    } else {
      patch(item === "wide" ? { lens: { ...draft.lens, wide: {} } } : { lenses: [...draft.lenses, item] });
      showLens(item);
    }
  }

  function applyPreset(preset) {
    const next = togglePreset(preset, draft);
    // A lens the preset just picked opens in the lens tabs, as a lens chip does.
    const added = LENS_TYPES.find((item) => !isLensPicked(draft, item) && isLensPicked(next, item));
    setDraft(next);
    if (added) showLens(added);
  }

  const lensConstraint = (lens && draft.lens[lens]) || {};
  const frontValues = lensValues("front", currentFacets, draft.front);
  const releaseFrom = draft.releaseFrom ? Number(draft.releaseFrom) : null;
  const releaseTo = draft.releaseTo ? Number(draft.releaseTo) : null;
  const counts = sectionCounts(draft);
  const activePresets = FILTER_PRESETS.filter((preset) => isPresetActive(preset, draft)).length;

  return (
    <div className="filter-panel">
      <div className="fp-header">
        <h2 className="fp-title">Filters</h2>
        <Select label="Sort by" value={sort} onChange={onSort}>
          {SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </Select>
      </div>

      <Section title="Quick presets" badge={activePresets}>
        <div className="fp-capsules">
          {FILTER_PRESETS.map((preset) => (
            <Capsule key={preset.id} selected={isPresetActive(preset, draft)} onClick={() => applyPreset(preset)}>
              {preset.label}
            </Capsule>
          ))}
        </div>
      </Section>

      <Section title="Phone" badge={counts.phone}>
        {brands.length > 0 && (
          <div className="fp-group fp-group-tight">
            <span className="fs-title">Brands</span>
            <BrandPicker brands={brands} selected={draft.brands} onToggle={toggleBrand} />
          </div>
        )}
        <StopRangeSlider
          title="Released"
          stops={RELEASE_YEARS}
          start={releaseFrom}
          end={releaseTo}
          valueText={bounds(releaseFrom, releaseTo, String, { above: "from ", below: "until " }) ?? ANY}
          startLabel={String(RELEASE_YEARS[0])}
          endLabel={String(RELEASE_YEARS.at(-1))}
          onChange={(from, to) => patch({ releaseFrom: from == null ? "" : String(from), releaseTo: to == null ? "" : String(to) })}
        />
        <Toggle label="Verified phones only" checked={verifiedOnly} onChange={(checked) => patch({ allPhones: !checked })} />
      </Section>

      <Section title="Rear cameras" badge={counts.rear}>
        <div className="fp-group fp-group-tight">
          <span className="fs-title">Lenses</span>
          <div className="fp-capsules">
            {LENS_TYPES.map((item) => (
              <Capsule key={item} selected={isLensPicked(draft, item)} onClick={() => toggleLens(item)}>
                {LENS_LABELS[item]}
              </Capsule>
            ))}
          </div>
        </div>

        {lens && (
          <div className="fp-lens-card">
            {pickedLenses.length > 1 && (
              <div className="fp-segments">
                {pickedLenses.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={item === lens ? "is-active" : ""}
                    aria-pressed={item === lens}
                    onClick={() => showLens(item)}
                  >
                    {LENS_LABELS[item]}
                  </button>
                ))}
              </div>
            )}
            <div key={lens} className={lensDirection ? `lens-panel lens-panel-${lensDirection}` : undefined}>
              <LensConditions
                lens={lens}
                value={lensConstraint}
                values={lensValues(lens, currentFacets, lensConstraint)}
                onChange={(value) => patch({ lens: { ...draft.lens, [lens]: value } })}
              />
            </div>
          </div>
        )}

        <Toggle label="Variable focal length" checked={draft.anyZoom} onChange={(anyZoom) => patch({ anyZoom })} />

        <FoldRow title="Video on every rear lens" summary={videoSummary(draft.allVideo)}>
          <VideoSliders value={draft.allVideo} values={everyLensVideoValues(currentFacets)} onChange={(allVideo) => patch({ allVideo })} />
        </FoldRow>
      </Section>

      <Section title="Front camera" badge={counts.front} defaultOpen={counts.front > 0}>
        <FocalSlider value={draft.front} values={frontValues} onChange={(front) => patch({ front })} />
        <ApertureSlider value={draft.front} values={frontValues} onChange={(front) => patch({ front })} />
        <ResolutionSlider value={draft.front} values={frontValues} onChange={(front) => patch({ front })} />
        <VideoSliders
          value={draft.front.video}
          values={frontValues.video}
          onChange={(video) => patch({ front: { ...draft.front, video } })}
        />
        <Toggle label="Two or more front cameras" checked={draft.twoFront} onChange={(twoFront) => patch({ twoFront })} />
      </Section>

      {/* Phones only: the panel sits above the results there, so this takes you to them */}
      <div className="fp-footer">
        <button type="button" className="ui-btn ui-btn-primary" onClick={onShowResults}>
          {total == null ? "Show results" : `Show ${total.toLocaleString("en-US")} ${total === 1 ? "phone" : "phones"}`}
        </button>
      </div>
    </div>
  );
}

function SearchBar({ initialQuery, onSearch }) {
  const [query, setQuery] = useState(initialQuery);

  function handleSubmit(event) {
    event.preventDefault();
    onSearch(query.trim());
  }

  return (
    <form className="catalog-search" role="search" onSubmit={handleSubmit}>
      <input
        type="search"
        className="catalog-search-input"
        placeholder="Search by model, brand or model code, e.g. Pixel 9 or SM-S928B"
        aria-label="Search phones"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <button type="submit" className="catalog-search-button" aria-label="Search">
        <Icon name="search" />
      </button>
    </form>
  );
}

function PhoneBrowse() {
  const [searchParams, setSearchParams] = useSearchParams();

  // Cut to what the API accepts, for a link with a longer text.
  const query = (searchParams.get("q") || "").slice(0, SEARCH_MAX);
  const sort = searchParams.get("sort") || "name";
  const filterText = searchParams.get("f") || "";
  const filter = useMemo(() => decodeFilter(filterText), [filterText]);

  const [brands, setBrands] = useState([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [view, setView] = useState(readView);
  const resultsRef = useRef(null);

  function changeView(next) {
    setView(next);
    storeView(next);
  }

  const pageParam = searchParams.get("page");
  const requestedPage = parsePage(pageParam);
  const bodyKey = JSON.stringify(searchBody(filter, { q: query, sort, page: requestedPage, limit: PAGE_SIZE }));

  const [state, setState] = useState(() => ({
    result: peekCatalogueSearch(JSON.parse(bodyKey)) ?? null,
    loadedKey: null,
    error: "",
  }));

  useEffect(() => {
    let ignore = false;

    getBrands().then(
      (data) => {
        if (!ignore) setBrands(data);
      },
      (err) => console.error(err),
    );

    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    let ignore = false;

    searchCatalogue(JSON.parse(bodyKey)).then(
      (result) => {
        if (!ignore) setState({ result, loadedKey: bodyKey, error: "" });
      },
      (err) => {
        console.error(err);
        // 400 INVALID_FILTER explains which value is wrong
        if (!ignore) setState({ result: null, loadedKey: bodyKey, error: err.status === 400 ? err.message : loadError(err, "Could not load phones.") });
      },
    );

    return () => {
      ignore = true;
    };
  }, [bodyKey]);

  // Past the last page (an old link, or fewer matches now): the last page replaces this history
  // entry. An unusable ?page= (2.5, abc) is cleaned up the same way.
  const loaded = state.loadedKey === bodyKey ? state.result : null;
  const lastPage = loaded ? Math.max(1, Math.ceil(loaded.total / (loaded.limit || PAGE_SIZE))) : null;
  const pastEnd = lastPage !== null && requestedPage > lastPage;
  const validPage = pastEnd ? lastPage : requestedPage;

  useEffect(() => {
    const wanted = validPage > 1 ? String(validPage) : null;
    if (pageParam === wanted) return;

    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (wanted) {
        next.set("page", wanted);
      } else {
        next.delete("page");
      }
      return next;
    }, { replace: true });
  }, [pageParam, validPage, setSearchParams]);

  function updateParams(changes, { keepPage = false, replace = false } = {}) {
    const next = new URLSearchParams(searchParams);

    for (const [key, value] of Object.entries(changes)) {
      if (value) {
        next.set(key, value);
      } else {
        next.delete(key);
      }
    }

    if (!keepPage) next.delete("page");
    setSearchParams(next, { replace });
  }

  function applyFilter(nextFilter) {
    updateParams({ f: encodeFilter(nextFilter) });
  }

  // The panel applies as you go, so its steps replace one history entry instead of piling up.
  function applyPanelFilter(text) {
    updateParams({ f: text }, { replace: true });
  }

  function showResults() {
    setFiltersOpen(false);
    resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function goToPage(page) {
    updateParams({ page: page > 1 ? String(page) : "" }, { keepPage: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const { result, error } = state;
  // The previous results stay on screen, dimmed, until the new ones arrive.
  // Past the end counts too: the last page is on its way, so no "No phones match" in between.
  const updating = pastEnd || (state.loadedKey !== bodyKey && !peekCatalogueSearch(JSON.parse(bodyKey)));

  const brandNames = new Map(brands.map((brand) => [brand.id, brand.name]));
  const chips = filterChips(filter, brandNames);

  const total = result?.total ?? 0;
  const page = result?.page ?? 1;
  const totalPages = Math.max(1, Math.ceil(total / (result?.limit || PAGE_SIZE)));
  const phones = result?.data ?? [];

  return (
    <main className="page">
      <div className="page-inner">
        <header className="page-header">
          <h1 className="page-title">Catalogue</h1>
          <div className="catalog-header-meta">
            {result && (
              <span className="page-subtitle">
                {total.toLocaleString("en-US")} {total === 1 ? "phone" : "phones"}
                {query && <> matching “{query}”</>}
              </span>
            )}
            <SegmentedSwitch
              label="Show phones as"
              options={VIEWS}
              value={view}
              onChange={changeView}
              renderOption={(option) => (
                <>
                  <Icon name={option} />
                  {VIEW_LABELS[option]}
                </>
              )}
            />
          </div>
        </header>

        <SearchBar key={query} initialQuery={query} onSearch={(value) => updateParams({ q: value })} />

        <div className="catalog-toolbar">
          <button
            type="button"
            className="ui-btn ui-btn-small"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <Icon name="filter" />
            {filtersOpen ? "Hide filters" : `Filters${chips.length ? ` (${chips.length})` : ""}`}
          </button>
        </div>

        <div className="catalog-layout">
          <aside className={`catalog-filters ${filtersOpen ? "is-open" : ""}`} aria-label="Filters">
            <FilterPanel
              filter={filter}
              filterText={filterText}
              sort={sort}
              brands={brands}
              total={result ? total : null}
              onSort={(value) => updateParams({ sort: value === "name" ? "" : value })}
              onApply={applyPanelFilter}
              onShowResults={showResults}
            />
          </aside>

          <section className="catalog-results" aria-busy={updating} ref={resultsRef}>
            {chips.length > 0 && (
              <ul className="catalog-chips" aria-label="Active filters">
                {chips.map((chip) => (
                  <li key={chip.key}>
                    <button
                      type="button"
                      className="catalog-chip"
                      aria-label={`Remove filter: ${chip.label}`}
                      onClick={() => applyFilter(chip.remove(filter))}
                    >
                      {chip.label}
                      <Icon name="close" />
                    </button>
                  </li>
                ))}
                <li>
                  <button type="button" className="catalog-chip-clear" onClick={() => applyFilter(EMPTY_FILTER)}>
                    Clear all
                  </button>
                </li>
              </ul>
            )}

            {updating && !result && !error && (
              view === "list" ? <PhoneListSkeleton /> : <PhoneGridSkeleton count={6} className="phone-grid phone-grid-3" />
            )}

            {error && !updating && <p className="page-status page-status-error">{error}</p>}

            {result && !updating && phones.length === 0 && (
              <p className="page-status">No phones match these criteria.</p>
            )}

            {phones.length > 0 && view === "list" && (
              <ul className={`catalog-list ${updating ? "is-updating" : ""}`}>
                {phones.map((phone) => (
                  <li key={phone.id}>
                    <PhoneListRow phone={phone} sort={sort} />
                  </li>
                ))}
              </ul>
            )}

            {phones.length > 0 && view === "grid" && (
              <ul className={`phone-grid phone-grid-3 ${updating ? "is-updating" : ""}`}>
                {phones.map((phone) => (
                  <li key={phone.id}>
                    <PhoneCard
                      phone={phone}
                      meta={[phoneViews(phone, sort), phone.releaseDate?.slice(0, 4)].filter(Boolean).join(" · ")}
                    />
                  </li>
                ))}
              </ul>
            )}

            {totalPages > 1 && !pastEnd && (
              <nav className="catalog-pagination" aria-label="Pages">
                <button type="button" className="ui-btn ui-btn-small" disabled={page <= 1} onClick={() => goToPage(page - 1)}>
                  <Icon name="arrowLeft" /> Previous
                </button>
                <span className="catalog-page-info">Page {page} of {totalPages}</span>
                <button type="button" className="ui-btn ui-btn-small" disabled={page >= totalPages} onClick={() => goToPage(page + 1)}>
                  Next <Icon name="arrowRight" />
                </button>
              </nav>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

export default PhoneBrowse;
