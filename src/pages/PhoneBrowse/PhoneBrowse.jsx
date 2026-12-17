import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getBrands } from "../../api/brands";
import { getCatalogueFacets, peekCatalogueSearch, prefetchSmartphone, searchCatalogue } from "../../api/smartphones";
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
  anyLensVideoValues,
  apertureLabel,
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
  videoWidthLabel,
  withMax,
  withMin,
  withSensorFrom,
  withSensorTo,
  withVideoWidth,
} from "../../utils/catalogueFilter";
import { formatReleaseDate, formatViews } from "../../utils/format";
import "./PhoneBrowse.css";

const PAGE_SIZE = 24;
const COUNT_DELAY_MS = 300;
const FIRST_RELEASE_YEAR = 2010;

const RELEASE_YEARS = Array.from(
  { length: new Date().getFullYear() - FIRST_RELEASE_YEAR + 2 },
  (_, index) => String(new Date().getFullYear() + 1 - index),
);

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
function PhoneListRow({ phone }) {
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
          <span className="catalog-row-views">{formatViews(phone.viewCount)}</span>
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

function toNumber(text) {
  return text === "" ? null : Number(text);
}

// The ?page= param as a whole page number; anything else (2.5, abc, 0) means the first page.
function parsePage(text) {
  const page = Number(text);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

function Select({ label, value, options, format = String, anyLabel, onChange }) {
  return (
    <select
      className="ui-select"
      aria-label={label}
      value={value ?? ""}
      onChange={(event) => onChange(toNumber(event.target.value))}
    >
      <option value="">{anyLabel}</option>
      {options.map((option) => (
        <option key={option} value={option}>{format(option)}</option>
      ))}
    </select>
  );
}

function Row({ label, children }) {
  return (
    <div className="fp-row">
      <span className="fp-row-label">{label}</span>
      <div className="fp-row-controls">{children}</div>
    </div>
  );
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

function VideoRow({ value = {}, values, onChange }) {
  return (
    <Row label="Video">
      <Select
        label="Video resolution"
        anyLabel="Any"
        value={value.width}
        options={values.widths}
        format={videoWidthLabel}
        onChange={(width) => onChange(withVideoWidth(value, width, values))}
      />
      <Select
        label="Video frame rate"
        anyLabel="Any fps"
        value={value.fps}
        options={values.frameRates(value.width)}
        format={(fps) => `${fps} fps`}
        onChange={(fps) => onChange({ ...value, fps })}
      />
    </Row>
  );
}

function FocalRow({ value, values, onChange }) {
  return (
    <Row label="Focal">
      <Select label="Shortest focal length" anyLabel="From" value={value.focalMin} options={values.focals} format={focalLabel}
        onChange={(next) => onChange(withMin(value, "focalMin", "focalMax", next))} />
      <Select label="Longest focal length" anyLabel="To" value={value.focalMax} options={values.focals} format={focalLabel}
        onChange={(next) => onChange(withMax(value, "focalMin", "focalMax", next))} />
    </Row>
  );
}

function ApertureRow({ value, values, onChange }) {
  return (
    <Row label="Aperture">
      <Select label="Brightest aperture" anyLabel="From" value={value.apertureMin} options={values.apertures} format={apertureLabel}
        onChange={(next) => onChange(withMin(value, "apertureMin", "apertureMax", next))} />
      <Select label="Darkest aperture" anyLabel="To" value={value.apertureMax} options={values.apertures} format={apertureLabel}
        onChange={(next) => onChange(withMax(value, "apertureMin", "apertureMax", next))} />
    </Row>
  );
}

function ResolutionRow({ value, values, onChange }) {
  return (
    <Row label="Resolution">
      <Select label="Minimum resolution" anyLabel="Any" value={value.resolutionMin} options={values.resolutions}
        format={(megapixels) => `≥ ${resolutionLabel(megapixels)}`}
        onChange={(resolutionMin) => onChange({ ...value, resolutionMin })} />
    </Row>
  );
}

function LensOptions({ lens, value, values, onChange }) {
  function toggleStabilisation(option) {
    const current = value.ois || [];
    onChange({
      ...value,
      ois: current.includes(option) ? current.filter((item) => item !== option) : [...current, option],
    });
  }

  return (
    <>
      <FocalRow value={value} values={values} onChange={onChange} />
      <ApertureRow value={value} values={values} onChange={onChange} />

      <Row label="Sensor">
        <Select label="Smallest sensor" anyLabel="From" value={value.sensorFrom} options={values.sensors} format={sensorLabel}
          onChange={(next) => onChange(withSensorFrom(value, next))} />
        <Select label="Largest sensor" anyLabel="To" value={value.sensorTo} options={values.sensors} format={sensorLabel}
          onChange={(next) => onChange(withSensorTo(value, next))} />
      </Row>

      <ResolutionRow value={value} values={values} onChange={onChange} />

      <Row label="Stabilisation">
        <div className="fp-capsules">
          {STABILISATION_OPTIONS.map((option) => (
            <Capsule key={option.value} selected={(value.ois || []).includes(option.value)} onClick={() => toggleStabilisation(option.value)}>
              {option.label}
            </Capsule>
          ))}
        </div>
      </Row>

      <VideoRow value={value.video} values={values.video} onChange={(video) => onChange({ ...value, video })} />

      {lens === "wide" && (
        <Toggle label="Variable aperture" checked={Boolean(value.variable)} onChange={(variable) => onChange({ ...value, variable })} />
      )}
      {lens === "tele" && (
        <Toggle label="Variable focal length" checked={Boolean(value.zoom)} onChange={(zoom) => onChange({ ...value, zoom })} />
      )}
    </>
  );
}

function Collapsible({ title, active, children }) {
  return (
    <details className="fp-section fp-details" open={active || undefined}>
      <summary>
        {title}
        <Icon name="chevronDown" />
      </summary>
      <div className="fp-section-body">{children}</div>
    </details>
  );
}

// Edits a draft of the filter; nothing changes until "Show N phones". Sort applies at once.
function FilterPanel({ initial, query, sort, brands, onSort, onApply }) {
  const [draft, setDraft] = useState(initial);
  const [selectedLens, setSelectedLens] = useState("wide");
  const [facets, setFacets] = useState({});
  const [count, setCount] = useState(null);

  const verifiedOnly = !draft.allPhones;
  const currentFacets = facets[verifiedOnly];
  const body = useMemo(() => searchBody(draft, { q: query, page: 1, limit: 1 }), [draft, query]);
  const bodyKey = JSON.stringify(body);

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

  // The live number on the button, once the draft stops changing.
  useEffect(() => {
    let ignore = false;

    const timer = setTimeout(() => {
      searchCatalogue(JSON.parse(bodyKey)).then(
        (result) => {
          if (!ignore) setCount(result.total);
        },
        () => {
          if (!ignore) setCount(null);
        },
      );
    }, COUNT_DELAY_MS);

    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [bodyKey]);

  function patch(changes) {
    setDraft((prev) => ({ ...prev, ...changes }));
  }

  function toggleList(key, value) {
    setDraft((prev) => ({
      ...prev,
      [key]: prev[key].includes(value) ? prev[key].filter((item) => item !== value) : [...prev[key], value],
    }));
  }

  function toggleLens(lens) {
    if (draft.lenses.includes(lens)) {
      const rest = { ...draft.lens };
      delete rest[lens];
      patch({ lenses: draft.lenses.filter((item) => item !== lens), lens: rest });
      if (selectedLens === lens) setSelectedLens("wide");
    } else {
      patch({ lenses: [...draft.lenses, lens] });
      setSelectedLens(lens);
    }
  }

  function applyPreset(preset) {
    const next = togglePreset(preset, draft);
    // A lens the preset just required with options opens in Lens options, as a lens chip does.
    const added = next.lenses.find((item) => !draft.lenses.includes(item) && next.lens[item]);
    setDraft(next);
    if (added) setSelectedLens(added);
  }

  function handleSubmit(event) {
    event.preventDefault();
    onApply(draft);
  }

  const lensTabs = ["wide", ...OPTIONAL_LENSES.filter((lens) => draft.lenses.includes(lens))];
  const lens = lensTabs.includes(selectedLens) ? selectedLens : "wide";
  const lensConstraint = draft.lens[lens] || {};
  const hasFilters = encodeFilter(draft) !== "";

  return (
    <form className="filter-panel" onSubmit={handleSubmit}>
      <div className="fp-header">
        <h2 className="fp-title">Filters</h2>
        <button type="button" className="fp-clear" disabled={!hasFilters} onClick={() => setDraft(EMPTY_FILTER)}>
          Clear all
        </button>
      </div>

      <div className="fp-section">
        <Row label="Sort by">
          <select className="ui-select" aria-label="Sort by" value={sort} onChange={(event) => onSort(event.target.value)}>
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </Row>
        <Toggle label="Verified only" checked={verifiedOnly} onChange={(checked) => patch({ allPhones: !checked })} />
      </div>

      <div className="fp-section">
        <h3 className="fp-section-title">Quick presets</h3>
        <div className="fp-capsules">
          {FILTER_PRESETS.map((preset) => (
            <Capsule key={preset.id} selected={isPresetActive(preset, draft)} onClick={() => applyPreset(preset)}>
              {preset.label}
            </Capsule>
          ))}
        </div>
      </div>

      {brands.length > 0 && (
        <div className="fp-section">
          <h3 className="fp-section-title">Brands</h3>
          <div className="fp-capsules">
            {brands.map((brand) => (
              <Capsule key={brand.id} selected={draft.brands.includes(brand.id)} onClick={() => toggleList("brands", brand.id)}>
                {brand.name}
              </Capsule>
            ))}
          </div>
        </div>
      )}

      <div className="fp-section">
        <h3 className="fp-section-title">Lenses</h3>
        <div className="fp-capsules">
          {OPTIONAL_LENSES.map((item) => (
            <Capsule key={item} selected={draft.lenses.includes(item)} onClick={() => toggleLens(item)}>
              {LENS_LABELS[item]}
            </Capsule>
          ))}
        </div>
      </div>

      <div className="fp-section">
        <h3 className="fp-section-title">Lens options</h3>
        {lensTabs.length > 1 && (
          <div className="fp-segments">
            {lensTabs.map((item) => (
              <button
                key={item}
                type="button"
                className={item === lens ? "is-active" : ""}
                aria-pressed={item === lens}
                onClick={() => setSelectedLens(item)}
              >
                {LENS_LABELS[item]}
              </button>
            ))}
          </div>
        )}
        <LensOptions
          key={lens}
          lens={lens}
          value={lensConstraint}
          values={lensValues(lens, currentFacets, lensConstraint)}
          onChange={(value) => patch({ lens: { ...draft.lens, [lens]: value } })}
        />
      </div>

      <Collapsible title="Any rear lens" active={draft.anyZoom || draft.anyVariable || draft.anyVideo.width != null || draft.anyVideo.fps != null}>
        <Toggle label="Variable focal length" checked={draft.anyZoom} onChange={(anyZoom) => patch({ anyZoom })} />
        <Toggle label="Variable aperture" checked={draft.anyVariable} onChange={(anyVariable) => patch({ anyVariable })} />
        <VideoRow value={draft.anyVideo} values={anyLensVideoValues(currentFacets)} onChange={(anyVideo) => patch({ anyVideo })} />
      </Collapsible>

      <Collapsible title="Every rear lens" active={draft.allVideo.width != null || draft.allVideo.fps != null}>
        <VideoRow value={draft.allVideo} values={everyLensVideoValues(currentFacets)} onChange={(allVideo) => patch({ allVideo })} />
      </Collapsible>

      <Collapsible title="Front camera" active={draft.twoFront || Object.keys(draft.front).length > 0}>
        <FocalRow value={draft.front} values={lensValues("front", currentFacets, draft.front)} onChange={(front) => patch({ front })} />
        <ApertureRow value={draft.front} values={lensValues("front", currentFacets, draft.front)} onChange={(front) => patch({ front })} />
        <ResolutionRow value={draft.front} values={lensValues("front", currentFacets, draft.front)} onChange={(front) => patch({ front })} />
        <VideoRow
          value={draft.front.video}
          values={lensValues("front", currentFacets, draft.front).video}
          onChange={(video) => patch({ front: { ...draft.front, video } })}
        />
        <Toggle label="Two or more front cameras" checked={draft.twoFront} onChange={(twoFront) => patch({ twoFront })} />
      </Collapsible>

      <Collapsible title="Release date" active={Boolean(draft.releaseFrom || draft.releaseTo)}>
        <Row label="Year">
          <select className="ui-select" aria-label="Released from" value={draft.releaseFrom} onChange={(event) => patch({ releaseFrom: event.target.value })}>
            <option value="">From</option>
            {RELEASE_YEARS.map((year) => <option key={year} value={year}>{year}</option>)}
          </select>
          <select className="ui-select" aria-label="Released until" value={draft.releaseTo} onChange={(event) => patch({ releaseTo: event.target.value })}>
            <option value="">To</option>
            {RELEASE_YEARS.map((year) => <option key={year} value={year}>{year}</option>)}
          </select>
        </Row>
      </Collapsible>

      <div className="fp-footer">
        <button type="submit" className="ui-btn ui-btn-primary">
          <Icon name="search" />
          {count === null ? "Show results" : `Show ${count.toLocaleString("en-US")} ${count === 1 ? "phone" : "phones"}`}
        </button>
      </div>
    </form>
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

  const query = searchParams.get("q") || "";
  const sort = searchParams.get("sort") || "name";
  const filterText = searchParams.get("f") || "";
  const filter = useMemo(() => decodeFilter(filterText), [filterText]);

  const [brands, setBrands] = useState([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [view, setView] = useState(readView);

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
        if (!ignore) setState({ result: null, loadedKey: bodyKey, error: err.status === 400 ? err.message : "Could not load phones." });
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

  function updateParams(changes, { keepPage = false } = {}) {
    const next = new URLSearchParams(searchParams);

    for (const [key, value] of Object.entries(changes)) {
      if (value) {
        next.set(key, value);
      } else {
        next.delete(key);
      }
    }

    if (!keepPage) next.delete("page");
    setSearchParams(next);
  }

  function applyFilter(nextFilter) {
    updateParams({ f: encodeFilter(nextFilter) });
    setFiltersOpen(false);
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
              key={filterText}
              initial={filter}
              query={query}
              sort={sort}
              brands={brands}
              onSort={(value) => updateParams({ sort: value === "name" ? "" : value })}
              onApply={applyFilter}
            />
          </aside>

          <section className="catalog-results" aria-busy={updating}>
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
                    <PhoneListRow phone={phone} />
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
                      meta={[formatViews(phone.viewCount), phone.releaseDate?.slice(0, 4)].filter(Boolean).join(" · ")}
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
