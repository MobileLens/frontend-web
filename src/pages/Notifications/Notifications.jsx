import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { errorText } from "../../api/client";
import { getNotifications, markAllNotificationsRead, markNotificationRead } from "../../api/notifications";
import Icon from "../../components/Icon/Icon";
import { PageSkeleton } from "../../components/PhoneCard/PhoneCard";
import { useAuth } from "../../context/useAuth";
import { useUnread } from "../../context/useUnread";
import { formatDateTime } from "../../utils/format";
import { NO_NOTIFICATIONS, addNotifications, markRead, notificationView } from "../../utils/notifications";
import { loadError } from "../../utils/requestErrors";
import "./Notifications.css";

export default function Notifications() {
  const { currentUser, loading } = useAuth();

  if (loading) return <PageSkeleton />;

  if (!currentUser) {
    return (
      <main className="page">
        <p className="page-status">
          <Link to="/login" state={{ from: "/notifications" }} className="text-link">Log in</Link> to see your notifications.
        </p>
      </main>
    );
  }

  return <NotificationList key={currentUser.id} />;
}

function NotificationList() {
  const { unread, setUnread, refreshUnread } = useUnread();
  const [list, setList] = useState(NO_NOTIFICATIONS);
  // A new object loads its page (again, after a failure).
  const [request, setRequest] = useState({ page: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [marking, setMarking] = useState(false);

  useEffect(() => {
    let ignore = false;

    getNotifications(request.page).then(
      (data) => {
        if (ignore) return;
        setList((current) => addNotifications(current, data));
        setLoading(false);
      },
      (err) => {
        console.error(err);
        if (ignore) return;
        setError(loadError(err, "Could not load your notifications."));
        setLoading(false);
      },
    );

    return () => {
      ignore = true;
    };
  }, [request]);

  // The badge should match the list that was just opened.
  useEffect(() => {
    refreshUnread();
  }, [refreshUnread]);

  function load(page) {
    setLoading(true);
    setError("");
    setRequest({ page });
  }

  // Also runs on the way to the page the notification links to, so a failure only corrects the badge.
  async function read(item) {
    if (item.read) return;
    setList((current) => ({ ...current, items: markRead(current.items, item.id) }));
    setUnread((count) => count - 1);

    try {
      await markNotificationRead(item.id);
    } catch (err) {
      console.error(err);
      setList((current) => ({ ...current, items: current.items.map((row) => (row.id === item.id ? item : row)) }));
      setError(errorText(err, "Could not mark the notification as read."));
      refreshUnread();
    }
  }

  async function readAll() {
    setMarking(true);
    setError("");

    try {
      await markAllNotificationsRead();
      setList((current) => ({ ...current, items: markRead(current.items) }));
      setUnread(0);
    } catch (err) {
      setError(errorText(err, "Could not mark the notifications as read."));
    } finally {
      setMarking(false);
    }
  }

  const { items, nextPage, hasMore } = list;
  const anyUnread = unread > 0 || items.some((item) => !item.read);

  return (
    <main className="page">
      <div className="page-narrow">
        <header className="page-header">
          <h1 className="page-title">Notifications</h1>
          {anyUnread && (
            <button type="button" className="ui-btn ui-btn-small" disabled={marking} onClick={readAll}>
              <Icon name="check" /> {marking ? "Marking…" : "Mark all as read"}
            </button>
          )}
        </header>

        {error && <p className="ui-alert ui-alert-error" role="alert">{error}</p>}
        {loading && items.length === 0 && <PageSkeleton />}
        {!loading && !error && items.length === 0 && (
          <p className="page-status">
            You have no notifications yet. Decisions about your reviews and cameras will show up here.
          </p>
        )}

        {items.length > 0 && (
          <ul className="notification-list">
            {items.map((item) => {
              const { text, reason, link } = notificationView(item);

              return (
                <li key={item.id} className={`notification ${item.read ? "" : "is-unread"}`}>
                  <div className="notification-body">
                    <p className="notification-text">
                      {!item.read && <span className="ui-badge notification-new">New</span>}
                      {link ? <Link to={link} className="notification-link" onClick={() => read(item)}>{text}</Link> : text}
                    </p>
                    {reason && <p className="notification-meta"><strong>Moderator&apos;s reason:</strong> {reason}</p>}
                    <p className="notification-meta">{formatDateTime(item.createdAt)}</p>
                  </div>
                  {!item.read && (
                    <button type="button" className="ui-btn ui-btn-small" aria-label={`Mark as read: ${text}`} onClick={() => read(item)}>
                      <Icon name="check" /> Mark as read
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {!loading && error && items.length === 0 && (
          <button type="button" className="ui-btn ui-btn-small" onClick={() => load(1)}><Icon name="refresh" /> Try again</button>
        )}
        {hasMore && (
          <button type="button" className="ui-btn ui-btn-small notification-more" disabled={loading} onClick={() => load(nextPage)}>
            {loading ? "Loading…" : "Show more"}
          </button>
        )}
      </div>
    </main>
  );
}
