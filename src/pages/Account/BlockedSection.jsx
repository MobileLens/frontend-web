import { useEffect, useState } from "react";
import { getBlockedUsers, getPhotoBlocks, unblockUploader, unblockUser } from "../../api/account";
import { formatDate } from "../../utils/format";
import { unblockProblem } from "../../utils/moderation";

function BlockedRow({ picture, name, since, label, busy, onUnblock }) {
  const date = formatDate(since);

  return (
    <li className="account-blocked-row">
      {picture}
      <div className="account-blocked-name">
        <strong className="account-strong">{name}</strong>
        {date && <span className="page-subtitle">Blocked on {date}</span>}
      </div>
      <button type="button" className="ui-btn ui-btn-small" aria-label={label} disabled={busy} onClick={onUnblock}>
        Unblock
      </button>
    </li>
  );
}

// People whose reviews and comments the user doesn't see, and uploaders whose photos they don't. The two lists have
// nothing in common to go by: who uploaded a photo isn't public.
export default function BlockedSection() {
  const [lists, setLists] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    let ignore = false;

    Promise.all([getBlockedUsers(), getPhotoBlocks()]).then(
      ([users, uploaders]) => {
        if (!ignore) setLists({ users, uploaders });
      },
      (err) => {
        console.error(err);
        if (!ignore) setFailed(true);
      },
    );

    return () => {
      ignore = true;
    };
  }, [attempt]);

  function retry() {
    setFailed(false);
    setAttempt(attempt + 1);
  }

  async function unblock(request, remove, text) {
    setBusy(true);
    setFeedback(null);

    try {
      await request();
      setLists(remove);
      setFeedback({ type: "success", text });
    } catch (err) {
      setFeedback({ type: "error", text: unblockProblem(err) });
    } finally {
      setBusy(false);
    }
  }

  const unblockAuthor = ({ userId }) => unblock(
    () => unblockUser(userId),
    (prev) => ({ ...prev, users: prev.users.filter((item) => item.userId !== userId) }),
    "User unblocked. You'll see their reviews and comments again.",
  );

  const unblockPhotos = ({ id }) => unblock(
    () => unblockUploader(id),
    (prev) => ({ ...prev, uploaders: prev.uploaders.filter((item) => item.id !== id) }),
    "Uploader unblocked. You'll see their photos again.",
  );

  return (
    <section className="ui-card" aria-labelledby="account-blocked">
      <h2 id="account-blocked" className="ui-card-title">Blocked users</h2>
      <p className="ui-card-text">
        You don&apos;t see reviews and comments by people you block, or gallery photos by uploaders you block. They aren&apos;t told.
      </p>

      {failed && (
        <>
          <p className="ui-alert ui-alert-error account-blocked-feedback" role="alert">Could not load blocked users.</p>
          <button type="button" className="ui-btn" onClick={retry}>Try again</button>
        </>
      )}
      {!failed && !lists && <p className="page-subtitle" role="status">Loading…</p>}

      {feedback && (
        <p role={feedback.type === "error" ? "alert" : "status"} className={`ui-alert ui-alert-${feedback.type} account-blocked-feedback`}>
          {feedback.text}
        </p>
      )}

      {lists && lists.users.length + lists.uploaders.length === 0 && <p className="page-subtitle">You haven&apos;t blocked anyone.</p>}

      {lists?.users.length > 0 && (
        <ul className="account-blocked">
          {lists.users.map((item) => (
            <BlockedRow
              key={item.userId}
              name={item.name}
              since={item.createdAt}
              label={`Unblock ${item.name}`}
              busy={busy}
              onUnblock={() => unblockAuthor(item)}
            />
          ))}
        </ul>
      )}

      {lists?.uploaders.length > 0 && (
        <>
          <h3 className="ui-label account-blocked-title">Photo uploaders</h3>
          <ul className="account-blocked">
            {lists.uploaders.map((item, index) => (
              <BlockedRow
                key={item.id}
                picture={item.photo && <img src={item.photo.thumbUrl || item.photo.url} alt="" loading="lazy" />}
                name={item.photo ? "Uploader of this photo" : "Uploader of a photo that is gone"}
                since={item.createdAt}
                label={`Unblock photo uploader ${index + 1}`}
                busy={busy}
                onUnblock={() => unblockPhotos(item)}
              />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
