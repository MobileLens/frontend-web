import { useEffect, useState } from "react";

import { searchSmartphones } from "../api/smartphones";

const SEARCH_DELAY_MS = 250;
const RESULT_LIMIT = 8;

/**
 * Searches the catalogue as the user types, once typing pauses. Results are tagged with the query
 * they answer, so a list from an earlier query is never returned (nor picked with Enter), and
 * `searching` holds from the keystroke until this query's reply or error arrives.
 * enabled: false stops searching (e.g. another tab is open). failed: this query's search failed.
 */
export function usePhoneSearch(query, { enabled = true } = {}) {
  const trimmed = query.trim();
  const active = enabled && trimmed !== "";
  const [reply, setReply] = useState({ query: null, results: [], failed: false });

  useEffect(() => {
    if (!active) return undefined;

    // Cleared on the next keystroke, so a slower reply to an older query is dropped.
    let ignore = false;
    const timer = setTimeout(() => {
      searchSmartphones(trimmed, RESULT_LIMIT).then(
        (results) => {
          if (!ignore) setReply({ query: trimmed, results, failed: false });
        },
        (err) => {
          console.error(err);
          if (!ignore) setReply({ query: trimmed, results: [], failed: true });
        },
      );
    }, SEARCH_DELAY_MS);

    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [active, trimmed]);

  const answered = active && reply.query === trimmed;

  return {
    results: answered ? reply.results : [],
    searching: active && !answered,
    failed: answered && reply.failed,
  };
}
