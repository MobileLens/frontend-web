// The state of a gallery loaded a page at a time (usePagedPhotos). pages: how many have loaded.
export const NO_PHOTOS = { photos: [], total: 0, pages: 0, loading: true, error: false };

// Page 1 replaces what is shown; a later page adds to it. A page with nothing new ends the list.
export function addPage(state, page, data) {
  const base = page === 1 ? [] : state.photos;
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
}

// The gallery is about to load again from page 1, without `photoId` when given (its uploader was just blocked).
// Which other photos are theirs isn't known: the API never says, so those go when the answer arrives.
export function startOver(state, photoId) {
  const photos = state.photos.filter((photo) => photo.id !== photoId);
  return { photos, total: state.total - (state.photos.length - photos.length), pages: 0, loading: true, error: false };
}
