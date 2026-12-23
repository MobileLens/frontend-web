import { useState } from "react";

import { SEARCH_MAX } from "../../api/smartphones";
import { usePhoneSearch } from "../../utils/usePhoneSearch";
import Icon from "../Icon/Icon";
import { PhoneImage } from "../PhoneCard/PhoneCard";
import "./PhoneSearch.css";

// A small phone picture in a rounded square, as in the search results.
export function PhoneThumb({ phone }) {
  return <span className="phone-search-thumb"><PhoneImage phone={phone} /></span>;
}

/**
 * Picks a catalogue phone: type a model name, then choose from the matches. Phones in excludeIds
 * are left out of the results. Used to add phones to the comparison and to a review.
 */
export default function PhoneSearch({ excludeIds = [], onPick, placeholder = "Add a phone: type a model name…", label = "Search for a phone to add", className = "" }) {
  const [query, setQuery] = useState("");
  // Only ever the current query's results, so Enter can't pick a match for what was typed before.
  const { results, searching, failed } = usePhoneSearch(query);

  function handlePick(phone) {
    onPick(phone);
    setQuery("");
  }

  const visibleResults = results.filter((phone) => !excludeIds.includes(phone.id));
  const empty = searching ? "Searching…" : failed ? "Could not search phones. Try again." : "No phones found.";

  return (
    <div className={`phone-search ${className}`}>
      <input
        type="search"
        className="ui-input"
        placeholder={placeholder}
        aria-label={label}
        maxLength={SEARCH_MAX}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          // Enter picks the first match instead of submitting the form around it.
          if (event.key !== "Enter") return;
          event.preventDefault();
          if (visibleResults[0]) handlePick(visibleResults[0]);
        }}
      />

      {query.trim() && (
        <ul className="phone-search-results">
          {visibleResults.length === 0 && <li className="phone-search-empty">{empty}</li>}
          {visibleResults.map((phone) => (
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
