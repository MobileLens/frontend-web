import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getFavorites, removeFavorite } from "../../api/favorites";
import Icon from "../../components/Icon/Icon";
import { PhoneCard, PhoneGridSkeleton } from "../../components/PhoneCard/PhoneCard";
import { useAuth } from "../../context/useAuth";
import { formatDate } from "../../utils/format";
import { loadError } from "../../utils/requestErrors";

// Reacts to the session: signing out here or in another tab, or a 401 clearing the token, turns the
// page into the log-in prompt (not "Could not load…"), and signing in again starts the list afresh.
function Favorites() {
  const { signedIn } = useAuth();

  if (!signedIn) {
    return (
      <main className="page">
        <div className="page-inner">
          <header className="page-header">
            <h1 className="page-title">Favorites</h1>
          </header>
          <p className="page-status">
            <Link to="/login" className="text-link">Log in</Link> to save phones you like and find them here.
          </p>
        </div>
      </main>
    );
  }

  return <FavoritesList />;
}

function FavoritesList() {
  const [favorites, setFavorites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let ignore = false;

    async function loadFavorites() {
      try {
        const data = await getFavorites();

        if (!ignore) {
          setFavorites(data);
        }
      } catch (err) {
        console.error(err);

        if (!ignore) {
          setError(loadError(err, "Could not load your favorite phones."));
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadFavorites();

    return () => {
      ignore = true;
    };
  }, []);

  async function handleRemove(smartphoneId) {
    const previous = favorites;
    setFavorites((items) => items.filter((item) => item.smartphoneId !== smartphoneId));
    setError("");

    try {
      await removeFavorite(smartphoneId);
    } catch (err) {
      console.error(err);
      // Only this phone comes back, in its old place: other removals made meanwhile may have worked.
      setFavorites((items) => {
        const shown = new Set(items.map((item) => item.smartphoneId));
        return previous.filter((item) => item.smartphoneId === smartphoneId || shown.has(item.smartphoneId));
      });
      setError(loadError(err, "Could not remove the phone from favorites."));
    }
  }

  return (
    <main className="page">
      <div className="page-inner">
        <header className="page-header">
          <h1 className="page-title">Favorites</h1>
          {!loading && (
            <span className="page-subtitle">
              {favorites.length} {favorites.length === 1 ? "phone" : "phones"}
            </span>
          )}
        </header>

        {loading && <PhoneGridSkeleton count={4} />}

        {error && <p className="page-status page-status-error">{error}</p>}

        {!loading && !error && favorites.length === 0 && (
          <p className="page-status">
            No favorites yet. <Link to="/browse" className="text-link">Browse the catalogue</Link> and
            use “Add to favorites” on a phone's page.
          </p>
        )}

        {!loading && favorites.length > 0 && (
          <ul className="phone-grid">
            {favorites.map((item) => {
              const added = formatDate(item.addedAt);

              return (
                <li key={item.smartphoneId}>
                  <PhoneCard
                    phone={item}
                    phoneId={item.smartphoneId}
                    meta={added ? `Added ${added}` : undefined}
                    action={(
                      <button
                        type="button"
                        className="phone-card-action phone-card-action-danger"
                        title="Remove from favorites"
                        aria-label={`Remove ${item.modelName} from favorites`}
                        onClick={() => handleRemove(item.smartphoneId)}
                      >
                        <Icon name="trash" />
                      </button>
                    )}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}

export default Favorites;
