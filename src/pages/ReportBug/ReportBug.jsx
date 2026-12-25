import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { APP_VERSION, sendBugReport, uploadScreenshot } from "../../api/bugReports";
import Icon from "../../components/Icon/Icon";
import { useAuth } from "../../context/useAuth";
import {
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  SCREENSHOTS_MAX,
  SCREENSHOT_TYPES,
  addScreenshots,
  bugReportProblem,
  descriptionProblem,
  pagePath,
  sendScreenshots,
} from "../../utils/bugReport";
import "./ReportBug.css";

const SYSTEM_MAX = 300; // the backend's limit

function SentWith({ page, crash, onRemoveCrash }) {
  return (
    <section className="report-bug-facts">
      <h2 className="ui-label">Sent with your report</h2>
      <dl>
        <div><dt>Version</dt><dd>{APP_VERSION}</dd></div>
        <div><dt>Browser</dt><dd>{navigator.userAgent}</dd></div>
        {page && <div><dt>Page</dt><dd>{page}</dd></div>}
      </dl>
      {crash && (
        <>
          <details>
            <summary>Error details</summary>
            <pre>{crash}</pre>
          </details>
          <button type="button" className="ui-btn ui-btn-small" onClick={onRemoveCrash}><Icon name="close" /> Don&apos;t send the error details</button>
        </>
      )}
    </section>
  );
}

// After sending. The report itself is safe by now; images that didn't get through can be sent again.
function Sent({ failed, sending, onRetry }) {
  const canRetry = failed.some((item) => item.retry);
  return (
    <div className="report-bug-sent">
      <p className="ui-alert ui-alert-success" role="status">Thank you! Your report was sent.</p>
      {failed.length > 0 && (
        <div className="report-bug-failed" role="alert">
          <p>Some images were not sent:</p>
          <ul>{failed.map((item) => <li key={item.position}>{item.file.name}: {item.reason}.</li>)}</ul>
        </div>
      )}
      <div className="ui-actions">
        {canRetry && (
          <button type="button" className="ui-btn ui-btn-primary" disabled={sending} onClick={onRetry}>
            <Icon name="refresh" /> {sending ? "Sending…" : "Send the images again"}
          </button>
        )}
        <Link className="ui-btn" to="/">Back to home</Link>
      </div>
    </div>
  );
}

/**
 * Tells the team about a problem with the site; no account needed. Links to it can pass in the router's state
 * the page the problem is on ({ page }) and, from a page that crashed, its error ({ crash }).
 */
export default function ReportBug() {
  const { state } = useLocation();
  const { signedIn } = useAuth();
  const page = pagePath(state?.page);

  const [description, setDescription] = useState("");
  const [tooShort, setTooShort] = useState("");
  const [email, setEmail] = useState("");
  const [crash, setCrash] = useState(() => (typeof state?.crash === "string" ? state.crash : null));
  const [screenshots, setScreenshots] = useState([]); // [{ file, url }]
  const [fileProblem, setFileProblem] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(null); // { report: { id, uploadToken }, failed }

  const descriptionInput = useRef(null);
  const fileInput = useRef(null);
  const previews = useRef(new Set());
  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function pick(event) {
    const { files, problem } = addScreenshots(screenshots.map((s) => s.file), [...event.target.files]);
    event.target.value = ""; // so the same file can be picked again after removing it
    setFileProblem(problem);
    setScreenshots(files.map((file) => {
      const known = screenshots.find((s) => s.file === file);
      if (known) return known;
      const url = URL.createObjectURL(file);
      previews.current.add(url);
      return { file, url };
    }));
  }

  function remove(removed) {
    URL.revokeObjectURL(removed.url);
    previews.current.delete(removed.url);
    setFileProblem("");
    setScreenshots(screenshots.filter((s) => s !== removed));
  }

  const sendImages = (report, items) => sendScreenshots(items, ({ file, position }) => uploadScreenshot(report, position, file));

  async function handleSubmit(event) {
    event.preventDefault();
    const problem = descriptionProblem(description);
    setTooShort(problem);
    if (problem) {
      // the button is far below the field, and focus alone can leave the field under the page header
      descriptionInput.current.focus({ preventScroll: true });
      descriptionInput.current.scrollIntoView({ block: "center" });
      return;
    }
    setSending(true);
    setError("");
    try {
      const report = await sendBugReport({
        description: description.trim(),
        contactEmail: signedIn ? null : email.trim() || null,
        system: navigator.userAgent.slice(0, SYSTEM_MAX),
        page,
        crash,
      });
      const failed = await sendImages(report, screenshots.map(({ file }, index) => ({ file, position: index + 1 })));
      setSent({ report, failed });
      window.scrollTo(0, 0);
    } catch (err) {
      setError(bugReportProblem(err));
    } finally {
      setSending(false);
    }
  }

  async function retry() {
    setSending(true);
    const again = await sendImages(sent.report, sent.failed.filter((item) => item.retry));
    setSent({ report: sent.report, failed: [...sent.failed.filter((item) => !item.retry), ...again] });
    setSending(false);
  }

  return (
    <main className="page">
      <div className="page-narrow">
        <header className="page-header">
          <h1 className="page-title">Report a bug</h1>
        </header>

        {sent ? <Sent failed={sent.failed} sending={sending} onRetry={retry} /> : (
          <form className="ui-form" onSubmit={handleSubmit}>
            <p className="ui-card-text">
              Is something on the site broken? Tell us here. If a phone&apos;s specs are wrong, use &ldquo;Report&rdquo; on that phone&apos;s page.
            </p>

            <label className="ui-field">
              <span className="ui-label">What happened?</span>
              <textarea
                ref={descriptionInput}
                className="ui-input"
                rows={6}
                aria-required="true"
                aria-invalid={Boolean(tooShort)}
                maxLength={DESCRIPTION_MAX}
                placeholder="What did you do, what did you expect, and what happened instead?"
                value={description}
                onChange={(event) => {
                  setDescription(event.target.value);
                  setTooShort("");
                }}
              />
              {tooShort
                ? <span className="ui-alert ui-alert-error" role="alert">{tooShort}</span>
                : <span className="report-bug-hint">At least {DESCRIPTION_MIN} characters.</span>}
            </label>

            <div className="ui-field">
              <span className="ui-label">Screenshots (optional, up to {SCREENSHOTS_MAX})</span>
              {screenshots.length > 0 && (
                <ul className="report-bug-screenshots">
                  {screenshots.map((screenshot) => (
                    <li key={screenshot.url}>
                      <img src={screenshot.url} alt={screenshot.file.name} />
                      <button type="button" className="ui-btn ui-btn-small" disabled={sending} aria-label={`Remove ${screenshot.file.name}`} onClick={() => remove(screenshot)}>
                        <Icon name="trash" /> Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {screenshots.length < SCREENSHOTS_MAX && (
                <div className="ui-actions">
                  <button type="button" className="ui-btn ui-btn-small" disabled={sending} onClick={() => fileInput.current.click()}>
                    <Icon name="image" /> Add screenshots
                  </button>
                  <input ref={fileInput} type="file" multiple hidden accept={SCREENSHOT_TYPES.join(",")} onChange={pick} />
                </div>
              )}
              {fileProblem && <p className="ui-alert ui-alert-error" role="alert">{fileProblem}</p>}
              <span className="report-bug-hint">Check that they don&apos;t show anything private.</span>
            </div>

            {!signedIn && (
              <label className="ui-field">
                <span className="ui-label">E-mail (optional)</span>
                <input
                  className="ui-input" type="email" maxLength={254} autoComplete="email"
                  value={email} onChange={(event) => setEmail(event.target.value)}
                />
                <span className="report-bug-hint">Only used if we have a question about this report.</span>
              </label>
            )}

            <SentWith page={page} crash={crash} onRemoveCrash={() => setCrash(null)} />
            <p className="report-bug-hint">
              Only the Mobilens team sees your report{signedIn && ", together with your username and e-mail"}. See the <Link to="/privacy">Privacy Policy</Link>.
            </p>

            {error && <p className="ui-alert ui-alert-error" role="alert">{error}</p>}
            <div className="ui-actions">
              <button type="submit" className="ui-btn ui-btn-primary" disabled={sending}>
                <Icon name="flag" /> {sending ? "Sending…" : "Send report"}
              </button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
