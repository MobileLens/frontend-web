import { useState } from "react";
import Icon from "../Icon/Icon";

const REASON_MAX = 500; // the backend's limit

/**
 * Asks a moderator for an optional reason before a decision against someone's work.
 * onConfirm(reason) gets the trimmed text, or undefined when it was left empty.
 */
export default function ReasonForm({ title, confirmLabel, confirmIcon = "check", danger = false, busy = false, onConfirm, onCancel }) {
  const [reason, setReason] = useState("");

  function handleSubmit(event) {
    event.preventDefault();
    onConfirm(reason.trim() || undefined);
  }

  return (
    <form className="ui-form reason-form" onSubmit={handleSubmit}>
      <label className="ui-field">
        <span className="ui-label">{title}</span>
        <textarea
          className="ui-input"
          rows={2}
          maxLength={REASON_MAX}
          placeholder="Reason (optional, the author can see it)"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          autoFocus
        />
      </label>
      <div className="ui-actions">
        <button type="submit" className={`ui-btn ui-btn-small ${danger ? "ui-btn-danger" : "ui-btn-primary"}`} disabled={busy}>
          <Icon name={confirmIcon} /> {confirmLabel}
        </button>
        <button type="button" className="ui-btn ui-btn-small" disabled={busy} onClick={onCancel}>
          <Icon name="close" /> Cancel
        </button>
      </div>
    </form>
  );
}
