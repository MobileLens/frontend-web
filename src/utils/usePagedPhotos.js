import { useCallback, useEffect, useState } from "react";
import { getSmartphonePhotos } from "../api/smartphones";

/**
 * A phone's verified sample photos (of one camera, or all), a page at a time.
 *
 * A page counts only once it has loaded: after a failure, showMore() asks for the same page again.
 * A page that brings nothing new (photos taken away meanwhile) ends the list, whatever the total
 * said. `viewerLoadMore` is for PhotoViewer, which asks for more by itself when the last loaded
 * photo is shown: it is withheld after a failure, so the viewer doesn't retry in a loop.
 */
export function usePagedPhotos(phoneId, perPage, cameraId) {
  const [state, setState] = useState({ photos: [], total: 0, pages: 0, loading: true, error: false });
  const [request, setRequest] = useState({ page: 1 });

  useEffect(() => {
    let ignore = false;
    const { page } = request;

    getSmartphonePhotos(phoneId, page, perPage, { cameraId }).then(
      (data) => {
        if (ignore) return;

        setState((prev) => {
          const base = page === 1 ? [] : prev.photos;
          const known = new Set(base.map((photo) => photo.id));
          const added = data.data.filter((photo) => !known.has(photo.id));
          const photos = [...base, ...added];

          return {
            photos,
            total: added.length > 0 ? Math.max(data.total, photos.length) : photos.length,
            pages: page,
            loading: false,
            error: false,
          };
        });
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
