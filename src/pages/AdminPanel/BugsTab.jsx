import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { closeBugReport, createBugIssue, getBugReports } from "../../api/admin";
import Icon from "../../components/Icon/Icon";
import PhotoViewer from "../../components/PhotoViewer/PhotoViewer";
import {
  ISSUE_BODY_MAX, ISSUE_REPOS, ISSUE_TITLE_MAX, KIND_LABELS, issueDraft, reportFacts, withStackTrace,
} from "../../utils/bugReport";
import { loadPageOrLast, withoutRow } from "./adminPages";
import { EmptyNote, Field, LoadState, Pager, Section } from "./adminUi";
import { errorText, formatDateTime, phoneName, useAdminData, useBusyIds } from "./adminUtils";

const PER_PAGE = 20;

const STATUSES = [
  { value: "open", label: "Open", empty: "No reports are waiting." },
  { value: "resolved", label: "Resolved", empty: "No resolved reports." },
  { value: "dismissed", label: "Dismissed", empty: "No dismissed reports." },
];

const KINDS = [
  { value: "", label: "All" },
  { value: "bug", label: "Bugs" },
  { value: "wrong_specs", label: "Wrong specs" },
];

function Filter({ label, options, value, onChange }) {
  return (
    <div className="lens-tabs review-filters" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`lens-tab ${option.value === value ? "is-active" : ""}`}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          <span className="lens-tab-name">{option.label}</span>
        </button>
      ))}
    </div>
  );
}

// Writing a GitHub issue. It starts with the technical facts only: some repositories are public, so the reporter's
// words stay here and the administrator describes the problem in their own.
function IssueForm({ report, busy, onSubmit, onCancel }) {
  const [draft, setDraft] = useState(() => issueDraft(report));
  const change = (key) => (event) => setDraft((prev) => ({ ...prev, [key]: event.target.value }));
  const { isPublic } = ISSUE_REPOS.find((repo) => repo.value === draft.repo);

  function handleSubmit(event) {
    event.preventDefault();
    onSubmit(draft);
  }

  return (
    <form className="ui-form admin-panel-box bug-issue-form" onSubmit={handleSubmit}>
      <Field label="Repository">
        <select className="ui-select" value={draft.repo} onChange={change("repo")}>
          {ISSUE_REPOS.map((repo) => (
            <option key={repo.value} value={repo.value}>{repo.value} ({repo.isPublic ? "public" : "private"})</option>
          ))}
        </select>
      </Field>
      {isPublic && (
        <p className="admin-warning" role="status">Everyone can read this repository. Don&apos;t copy personal data from the report.</p>
      )}
      <Field label="Title">
        <input className="ui-input" required maxLength={ISSUE_TITLE_MAX} value={draft.title} onChange={change("title")} autoFocus />
      </Field>
      <Field label="Description" hint="Describe the problem in your own words. Nothing else from the report is sent.">
        <textarea className="ui-input" rows={8} maxLength={ISSUE_BODY_MAX} value={draft.body} onChange={change("body")} />
      </Field>
      <div className="ui-actions">
        <button type="submit" className="ui-btn ui-btn-small ui-btn-primary" disabled={busy || !draft.title.trim()}>
          <Icon name="check" /> {busy ? "Creating…" : "Create issue"}
        </button>
        {report.crash && (
          <button
            type="button" className="ui-btn ui-btn-small" disabled={busy}
            onClick={() => setDraft((prev) => ({ ...prev, body: withStackTrace(prev.body, report.crash).slice(0, ISSUE_BODY_MAX) }))}
          >
            <Icon name="plus" /> Insert stack trace
          </button>
        )}
        <button type="button" className="ui-btn ui-btn-small" disabled={busy} onClick={onCancel}><Icon name="close" /> Cancel</button>
      </div>
    </form>
  );
}

function Reporter({ report }) {
  const email = report.reporter ? report.reporter.email : report.contactEmail;
  return (
    <>
      {report.reporter ? report.reporter.name : "A guest"}
      {email && <> (<a href={`mailto:${email}`}>{email}</a>)</>}
    </>
  );
}

function BugItem({ report, form, onOpenScreenshot, children }) {
  return (
    <li className="admin-list-item">
      <div className="admin-list-main">
        <div className="ui-label">{KIND_LABELS[report.kind] ?? report.kind}</div>
        <p className="bug-description">{report.description}</p>

        <dl className="bug-facts">
          {reportFacts(report).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
          {report.phone && (
            <div><dt>Matched</dt><dd><Link to={`/phone/${report.phone.id}`}>{phoneName(report.phone)}</Link></dd></div>
          )}
        </dl>

        {report.screenshots.length > 0 && (
          <div className="bug-screenshots">
            {report.screenshots.map((screenshot, index) => (
              <button key={screenshot.position} type="button" className="report-photo" aria-label={`Open screenshot ${index + 1}`} onClick={() => onOpenScreenshot(report, index)}>
                <img src={screenshot.url} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        )}

        {report.crash && (
          <details className="bug-crash">
            <summary>Error details</summary>
            <pre>{report.crash}</pre>
          </details>
        )}

        <div className="admin-meta">
          <Reporter report={report} /> · {formatDateTime(report.createdAt)}
          {report.resolvedAt && ` · closed by ${report.resolvedBy?.name || "a deleted user"} ${formatDateTime(report.resolvedAt)}`}
          {" · "}{report.id}
        </div>
        {form}
      </div>
      <div className="ui-actions admin-list-actions">
        {report.cameraReportUrl && (
          <a className="ui-btn ui-btn-small" href={report.cameraReportUrl} target="_blank" rel="noreferrer"><Icon name="camera" /> Open camera report</a>
        )}
        {report.issueUrl && (
          <a className="ui-btn ui-btn-small" href={report.issueUrl} target="_blank" rel="noreferrer"><Icon name="arrowRight" /> GitHub issue</a>
        )}
        {children}
      </div>
    </li>
  );
}

export default function BugsTab({ isAdmin, notify, onChanged }) {
  const [{ status, kind, page }, setView] = useState({ status: "open", kind: "", page: 1 });
  // The filters go with the rows, so another filter's reports are never shown under this one.
  const load = useCallback(async () => {
    const result = await loadPageOrLast((...args) => getBugReports(status, kind, ...args), page, PER_PAGE);
    return { ...result, status, kind };
  }, [status, kind, page]);
  const { data, loading, reloading, error, reload, setData } = useAdminData(load);
  const { isBusy, run } = useBusyIds();
  const [issueFor, setIssueFor] = useState(null);
  const [opened, setOpened] = useState(null); // { photos, index }

  const rows = data?.status === status && data.kind === kind ? data.data : null;

  function refresh() {
    reload();
    onChanged();
  }

  function close(report, newStatus) {
    run(report.id, async () => {
      try {
        await closeBugReport(report.id, newStatus);
        setData((prev) => withoutRow(prev, report.id));
        notify(newStatus === "resolved" ? "Report resolved." : "Report dismissed.");
        refresh();
      } catch (err) {
        notify(errorText(err, "Could not close the report."), "error");
        // someone else closed it first
        if (err.code === "REPORT_ALREADY_CLOSED" || err.code === "REPORT_NOT_FOUND") refresh();
      }
    });
  }

  function showIssue(report, issueUrl) {
    setIssueFor(null);
    setData((prev) => ({ ...prev, data: prev.data.map((row) => (row.id === report.id ? { ...row, issueUrl } : row)) }));
  }

  function createIssue(report, issue) {
    run(report.id, async () => {
      try {
        const { issueUrl } = await createBugIssue(report.id, issue);
        showIssue(report, issueUrl);
        notify("GitHub issue created. The report stays open until you close it.");
      } catch (err) {
        notify(errorText(err, "Could not create the issue."), "error");
        if (err.code === "ISSUE_EXISTS") showIssue(report, err.data.issueUrl);
      }
    });
  }

  const openScreenshot = (report, index) =>
    setOpened({ index, photos: report.screenshots.map(({ position, url }) => ({ id: `${report.id}-${position}`, url })) });

  return (
    <Section title="Bug and wrong-specs reports" count={rows ? data.total : undefined}>
      {opened && <PhotoViewer photos={opened.photos} initialIndex={opened.index} onClose={() => setOpened(null)} />}

      <p className="admin-hint admin-section-intro">
        Problems with Mobilens itself, from the website and the apps. &ldquo;Wrong specs&rdquo; means that an app read the cameras of the
        reporter&apos;s own phone wrongly; its camera report has everything the phone said.
      </p>

      <Filter label="Status" options={STATUSES} value={status} onChange={(value) => setView({ status: value, kind, page: 1 })} />
      <Filter label="Kind" options={KINDS} value={kind} onChange={(value) => setView({ status, kind: value, page: 1 })} />

      <LoadState loading={loading} reloading={reloading && !rows} error={error} errorMessage="Could not load the reports." />
      {rows?.length === 0 && !reloading && <EmptyNote>{STATUSES.find((item) => item.value === status).empty}</EmptyNote>}

      {rows?.length > 0 && (
        <ul className="admin-list">
          {rows.map((report) => (
            <BugItem
              key={report.id}
              report={report}
              onOpenScreenshot={openScreenshot}
              form={issueFor === report.id && (
                <IssueForm
                  report={report}
                  busy={isBusy(report.id)}
                  onSubmit={(issue) => createIssue(report, issue)}
                  onCancel={() => setIssueFor(null)}
                />
              )}
            >
              {isAdmin && !report.issueUrl && issueFor !== report.id && (
                <button type="button" className="ui-btn ui-btn-small" disabled={isBusy(report.id)} onClick={() => setIssueFor(report.id)}>
                  <Icon name="edit" /> Create GitHub issue
                </button>
              )}
              {status === "open" && (
                <>
                  <button type="button" className="ui-btn ui-btn-small ui-btn-primary" disabled={isBusy(report.id)} onClick={() => close(report, "resolved")}>
                    <Icon name="check" /> Resolve
                  </button>
                  <button type="button" className="ui-btn ui-btn-small" disabled={isBusy(report.id)} onClick={() => close(report, "dismissed")}>
                    <Icon name="close" /> Dismiss
                  </button>
                </>
              )}
            </BugItem>
          ))}
        </ul>
      )}

      {rows && <Pager page={data.page} totalPages={Math.ceil(data.total / PER_PAGE)} onChange={(next) => setView({ status, kind, page: next })} />}
    </Section>
  );
}
