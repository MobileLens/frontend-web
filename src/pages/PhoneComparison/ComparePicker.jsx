import { useEffect, useState } from "react";

import { getFavorites } from "../../api/favorites";
import { searchSmartphones } from "../../api/smartphones";
import Icon from "../../components/Icon/Icon";
import { PhoneThumb } from "../../components/PhoneSearch/PhoneSearch";
import "../../components/PhoneSearch/PhoneSearch.css";
import { isLoggedIn } from "../../utils/auth";
import { getRecentPhones } from "../../utils/recentPhones";

const SEARCH_DELAY_MS = 250;

const phoneText = (phone) => `${phone.brandName || ""} ${phone.modelName || ""}`.toLowerCase();

// Adds a phone to the comparison, as in the Android app: search the catalogue, or pick from your
// favourites or the phones you opened recently. Typing narrows whichever list is open.
export default function ComparePicker({ excludeIds, onPick }) {
  const loggedIn = isLoggedIn();
  const tabs = [
    { value: "search", label: "Search" },
    ...(loggedIn ? [{ value: "favorites", label: "Favorites" }] : []),
    { value: "recent", label: "Recently viewed" },
  ];

  const [tab, setTab] = useState("search");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [favorites, setFavorites] = useState(null);
  const [recent, setRecent] = useState(getRecentPhones);

  useEffect(() => {
    const trimmed = query.trim();
    if (tab !== "search" || !trimmed) return undefined;

    let ignore = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const phones = await searchSmartphones(trimmed, 8);
        if (!ignore) setResults(phones);
      } catch (err) {
        console.error(err);
      } finally {
        if (!ignore) setSearching(false);
      }
    }, SEARCH_DELAY_MS);

    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [query, tab]);

  useEffect(() => {
    if (tab !== "favorites" || favorites) return undefined;
    let ignore = false;

    getFavorites().then(
      (items) => {
        if (!ignore) setFavorites(items.map((item) => ({ ...item, id: item.smartphoneId })));
      },
      (err) => {
        console.error(err);
        if (!ignore) setFavorites([]);
      },
    );
    return () => {
      ignore = true;
    };
  }, [tab, favorites]);

  function choose(value) {
    setTab(value);
    if (value === "recent") setRecent(getRecentPhones());
  }

  function handlePick(phone) {
    onPick(phone);
    setQuery("");
    setResults([]);
  }

  const needle = query.trim().toLowerCase();
  const local = tab === "favorites" ? favorites : tab === "recent" ? recent : null;
  const list = (tab === "search" ? (needle ? results : []) : (local || []).filter((phone) => !needle || phoneText(phone).includes(needle)))
    .filter((phone) => !excludeIds.includes(phone.id))
    .slice(0, 8);

  let empty = null;
  if (tab === "search" && needle && list.length === 0) empty = searching ? "Searching…" : "No phones found.";
  if (tab === "favorites" && list.length === 0) empty = favorites ? (needle ? "No favourite matches." : "No other favourites to add.") : "Loading…";
  if (tab === "recent" && list.length === 0) {
    empty = needle ? "No recent phone matches." : recent.length ? "Your recent phones are all in the comparison." : "Phones you open will show up here.";
  }

  return (
    <div className="phone-search compare-add compare-picker">
      <div className="compare-picker-tabs" role="tablist" aria-label="Add from">
        {tabs.map((item) => (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={tab === item.value}
            className={`compare-picker-tab ${tab === item.value ? "is-active" : ""}`}
            onClick={() => choose(item.value)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <input
        type="search"
        className="ui-input"
        placeholder={tab === "search" ? "Add a phone: type a model name…" : "Filter the list…"}
        aria-label={tab === "search" ? "Search for a phone to add" : "Filter the list"}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          if (list[0]) handlePick(list[0]);
        }}
      />

      {(list.length > 0 || empty) && (
        <ul className={`phone-search-results ${tab === "search" ? "" : "is-inline"}`}>
          {empty && <li className="phone-search-empty">{empty}</li>}
          {list.map((phone) => (
            <li key={phone.id}>
              <button type="button" className="phone-search-option" onClick={() => handlePick(phone)}>
                <PhoneThumb phone={phone} />
                <span>
                  {phone.brandName && <span className="phone-brand">{phone.brandName} </span>}
                  <strong>{phone.modelName}</strong>
                </span>
                <span className="phone-search-plus" aria-hidden="true"><Icon name="plus" /></span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
