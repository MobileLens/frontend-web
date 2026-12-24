import { useCallback, useEffect, useState } from "react";
import { UPLOADER_BLOCKED_EVENT } from "../api/account";
import { getSmartphonePhotos } from "../api/smartphones";
import { AUTH_EVENT } from "./auth";
import { NO_PHOTOS, addPage, startOver } from "./photoPages";

/**
 * A phone's verified sample photos (of one camera, or all), a page at a time.
 *
 * A page counts only once it has loaded: after a failure, showMore() asks for the same page again.
 * A page that brings nothing new (photos taken away meanwhile) ends the list, whatever the total
 * said. `viewerLoadMore` is for PhotoViewer, which asks for more by itself when the last loaded
 * photo is shown: it is withheld after a failure, so the viewer doesn't retry in a loop.
 *
 * Starts over when an uploader is blocked from any gallery on the page, and when the user signs in
 * or out, because which photos there are and which are theirs depends on who is looking.
 */
export function usePagedPhotos(phoneId, perPage, cameraId) {
  const [state, setState] = useState(NO_PHOTOS);
  const [request, setRequest] = useState({ page: 1 });

  useEffect(() => {
    let ignore = false;
    const { page } = request;

    getSmartphonePhotos(phoneId, page, perPage, { cameraId }).then(
      (data) => {
        if (!ignore) setState((prev) => addPage(prev, page, data));
      },
      (err) => {
        console.error(err);
        if (!ignore) setState((prev) => ({ ...prev, loading: false, error: true }));
      },
    );

    return () => {
      ignore = true;
    };
  }, [phoneId, perPage, cameraId, request]);

  useEffect(() => {
    function reload(event) {
      setState((prev) => startOver(prev, event.detail?.photoId));
      setRequest({ page: 1 });
    }

    window.addEventListener(UPLOADER_BLOCKED_EVENT, reload);
    window.addEventListener(AUTH_EVENT, reload);

    return () => {
      window.removeEventListener(UPLOADER_BLOCKED_EVENT, reload);
      window.removeEventListener(AUTH_EVENT, reload);
    };
  }, []);

  const showMore = useCallback(() => {
    setState((prev) => ({ ...prev, loading: true, error: false }));
    setRequest({ page: state.pages + 1 });
  }, [state.pages]);

  const { photos, total, loading, error } = state;

  return {
    photos,
    total,
    loading,
    error,
    hasMore: photos.length < total,
    showMore,
    viewerLoadMore: error ? undefined : showMore,
  };
}
