import { useState } from "react";
import { reportContent } from "../../api/account";
import { REPORT_DETAILS_MAX, REPORT_REASONS, reportProblem } from "../../utils/moderation";
import Icon from "../Icon/Icon";
import ModerationDialog from "./ModerationDialog";

// target: { type, id }, with name for a user and lenses for a phone.
export default function ReportDialog({ target, onClose }) {
  const title = target.name ? `Report ${target.name}` : `Report ${target.type}`;
  const [cameraId, setCameraId] = useState("");
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setSending(true);
    setError("");

    try {
      await reportContent({
        targetType: target.type, targetId: target.id, reason, details: details.trim() || undefined, cameraId: cameraId || undefined,
      });
      setSent(true);
    } catch (err) {
      setError(reportProblem(err));
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <ModerationDialog key="sent" title={title} onClose={onClose}>
        <p className="ui-card-text" role="status">Report sent. A moderator will look at it.</p>
        <div className="ui-actions">
          <button type="button" className="ui-btn ui-btn-primary" onClick={onClose}><Icon name="check" /> Done</button>
        </div>
      </ModerationDialog>
    );
  }

  return (
    <ModerationDialog key="form" title={title} onClose={onClose}>
      <form className="ui-form" onSubmit={handleSubmit}>
        <fieldset className="moderation-reasons">
          <legend className="ui-card-text">{target.type === "user" ? "What did this user do?" : "What's wrong with it?"} Only moderators see your report.</legend>
          {REPORT_REASONS.map(({ value, label }) => (
            <label key={value} className="ui-check">
              <input type="radio" name="reason" value={value} checked={reason === value} onChange={() => setReason(value)} required />
              {label}
            </label>
          ))}
        </fieldset>

        {target.lenses?.length > 0 && (
          <label className="ui-field">
            <span className="ui-label">Which lens? (optional)</span>
            <select className="ui-select" value={cameraId} onChange={(event) => setCameraId(event.target.value)}>
              <option value="">The whole phone</option>
              {target.lenses.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
        )}

        <label className="ui-field">
          <span className="ui-label">Details (optional)</span>
          <textarea className="ui-input" rows={3} maxLength={REPORT_DETAILS_MAX} value={details} onChange={(event) => setDetails(event.target.value)} />
        </label>

        {error && <p className="ui-alert ui-alert-error" role="alert">{error}</p>}

        <div className="ui-actions">
          <button type="submit" className="ui-btn ui-btn-primary" disabled={sending || !reason}>
            <Icon name="flag" /> {sending ? "Sending…" : "Send report"}
          </button>
          <button type="button" className="ui-btn" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </ModerationDialog>
  );
}
