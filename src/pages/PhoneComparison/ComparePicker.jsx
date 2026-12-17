import { useEffect, useState } from "react";

import { getFavorites } from "../../api/favorites";
import Icon from "../../components/Icon/Icon";
import { PhoneThumb } from "../../components/PhoneSearch/PhoneSearch";
import "../../components/PhoneSearch/PhoneSearch.css";
import { useAuth } from "../../context/useAuth";
import { getRecentPhones } from "../../utils/recentPhones";
import { usePhoneSearch } from "../../utils/usePhoneSearch";

const phoneText = (phone) => `${phone.brandName || ""} ${phone.modelName || ""}`.toLowerCase();

// Adds a phone to the comparison, as in the Android app: search the catalogue, or pick from your
// favourites or the phones you opened recently. Typing narrows whichever list is open.
export default function ComparePicker({ excludeIds, onPick }) {
  const { signedIn } = useAuth();
  const tabs = [
    { value: "search", label: "Search" },
    ...(signedIn ? [{ value: "favorites", label: "Favorites" }] : []),
    { value: "recent", label: "Recently viewed" },
  ];

  const [selectedTab, setSelectedTab] = useState("search");
  const [query, setQuery] = useState("");
  // Favourites are fetched once, for the user who was signed in then.
  const [favorites, setFavorites] = useState(null);
  const [favoritesSignedIn, setFavoritesSignedIn] = useState(signedIn);
  const [recent, setRecent] = useState(getRecentPhones);

  // Signed out (or in again) meanwhile: forget the old list; the Favorites tab goes with the session.
  if (favoritesSignedIn !== signedIn) {
    setFavoritesSignedIn(signedIn);
    setFavorites(null);
  }
  const tab = tabs.some((item) => item.value === selectedTab) ? selectedTab : "search";

  const { results, searching, failed } = usePhoneSearch(query, { enabled: tab === "search" });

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
    setSelectedTab(value);
    if (value === "recent") setRecent(getRecentPhones());
  }

  // Tabs as the ARIA pattern expects: one tab stop, the arrow keys (and Home/End) move between tabs.
  function handleTabKey(event) {
    const index = tabs.findIndex((item) => item.value === tab);
    const moves = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tabs.length - 1 };
    if (!(event.key in moves)) return;
    event.preventDefault();

    const next = (moves[event.key] + tabs.length) % tabs.length;
    choose(tabs[next].value);
    event.currentTarget.querySelectorAll('[role="tab"]')[next]?.focus();
  }

  function handlePick(phone) {
    onPick(phone);
    setQuery("");
  }

  const needle = query.trim().toLowerCase();
  const local = tab === "favorites" ? favorites : tab === "recent" ? recent : null;
  const list = (tab === "search" ? (needle ? results : []) : (local || []).filter((phone) => !needle || phoneText(phone).includes(needle)))
    .filter((phone) => !excludeIds.includes(phone.id))
    .slice(0, 8);

  let empty = null;
  if (tab === "search" && needle && list.length === 0) {
    empty = searching ? "Searching…" : failed ? "Could not search phones. Try again." : "No phones found.";
  }
  if (tab === "favorites" && list.length === 0) empty = favorites ? (needle ? "No favourite matches." : "No other favourites to add.") : "Loading…";
  if (tab === "recent" && list.length === 0) {
    empty = needle ? "No recent phone matches." : recent.length ? "Your recent phones are all in the comparison." : "Phones you open will show up here.";
  }

  return (
    <div className="phone-search compare-add compare-picker">
      <div className="compare-picker-tabs" role="tablist" aria-label="Add from" onKeyDown={handleTabKey}>
        {tabs.map((item) => (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={tab === item.value}
            tabIndex={tab === item.value ? 0 : -1}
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
