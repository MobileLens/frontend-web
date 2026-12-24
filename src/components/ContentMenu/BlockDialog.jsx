import { useState } from "react";
import { blockUploader, blockUser } from "../../api/account";
import { blockProblem, uploaderBlockProblem } from "../../utils/moderation";
import Icon from "../Icon/Icon";
import ModerationDialog from "./ModerationDialog";

// Asks before blocking an author, or (author: null) whoever uploaded a gallery photo. Blocks of the two are separate and
// the text says so: if one hid both, the reviews that vanish along with the photos would show whose photos they are.
export default function BlockDialog({ author, photoId, onClose, onBlocked }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleBlock() {
    setBusy(true);
    setError("");

    try {
      await (author ? blockUser(author.id) : blockUploader(photoId));
      onBlocked();
    } catch (err) {
      setError(author ? blockProblem(err) : uploaderBlockProblem(err));
      setBusy(false);
    }
  }

  return (
    <ModerationDialog title={author ? `Block ${author.name || "this user"}?` : "Block this photo's uploader?"} onClose={onClose}>
      <p className="ui-card-text">
        {author
          ? "You won't see this user's reviews and comments any more; phone galleries stay as they are. They won't be told, and they can still see yours."
          : "You won't see any gallery photos by the person who uploaded this one. We don't show who that is, so their reviews and comments, if any, stay visible. They won't be told."}
        {" "}You can unblock them at any time in your account, under Blocked users.
      </p>

      {error && <p className="ui-alert ui-alert-error moderation-error" role="alert">{error}</p>}

      <div className="ui-actions">
        <button type="button" className="ui-btn ui-btn-danger" disabled={busy} onClick={handleBlock}>
          <Icon name="ban" /> {busy ? "Blocking…" : "Block"}
        </button>
        <button type="button" className="ui-btn" onClick={onClose} data-initial-focus>Cancel</button>
      </div>
    </ModerationDialog>
  );
}
