import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { closeReport, getReports, reviewPhoto } from "../../api/admin";
import { deleteComment } from "../../api/reviews";
import Icon from "../../components/Icon/Icon";
import PhotoViewer from "../../components/PhotoViewer/PhotoViewer";
import ReasonForm from "../../components/ReasonForm/ReasonForm";
import { reasonLabel, reportTarget } from "../../utils/moderation";
import { loadPageOrLast, withoutRow } from "./adminPages";
import { EmptyNote, LoadState, Pager, Section } from "./adminUi";
import { errorText, formatDateTime, useAdminData, useBusyIds } from "./adminUtils";

const PER_PAGE = 20;

const STATUSES = [
  { value: "open", label: "Open", empty: "No reports are waiting." },
  { value: "resolved", label: "Resolved", empty: "No resolved reports." },
  { value: "dismissed", label: "Dismissed", empty: "No dismissed reports." },
];

function ReportItem({ report, form, onOpenPhoto, children }) {
  const { kind, title, link, note } = reportTarget(report);
  const photo = report.targetType === "photo" ? report.target : null;

  return (
    <li className="admin-list-item">
      {photo && (
        <button type="button" className="report-photo" aria-label="Open the photo" onClick={() => onOpenPhoto(photo)}>
          <img src={photo.thumbUrl || photo.url} alt="" loading="lazy" />
        </button>
      )}
      <div className="admin-list-main">
        <div className="ui-label">{kind}{report.reportCount > 1 && ` · ${report.reportCount} open reports`}</div>
        {link ? <Link className="admin-list-title report-title" to={link}>{title}</Link> : <span className="admin-list-title">{title}</span>}
        {note && <div className="admin-meta">{note}</div>}
        <p className="admin-excerpt">
          <strong>{reasonLabel(report.reason)}</strong>{report.details && `: ${report.details}`}
        </p>
        <div className="admin-meta">
          Reported by {report.reporter?.name || "a deleted user"} · {formatDateTime(report.createdAt)}
          {report.resolvedAt && ` · closed by ${report.resolvedBy?.name || "a deleted user"} ${formatDateTime(report.resolvedAt)}`}
        </div>
        {form}
      </div>
      <div className="ui-actions admin-list-actions">{children}</div>
    </li>
  );
}

export default function ReportsTab({ notify, onChanged }) {
  const [{ status, page }, setView] = useState({ status: "open", page: 1 });
  // The status goes with the rows, so another filter's reports are never shown under this one.
  const load = useCallback(async () => {
    const result = await loadPageOrLast((...args) => getReports(status, ...args), page, PER_PAGE);
    return { ...result, status };
  }, [status, page]);
  const { data, loading, reloading, error, reload, setData } = useAdminData(load);
  const { isBusy, run } = useBusyIds();
  const [deletingId, setDeletingId] = useState(null);
  const [openPhoto, setOpenPhoto] = useState(null);

  const rows = data?.status === status ? data.data : null;

  function refresh() {
    reload();
    onChanged();
  }

  function close(report, newStatus) {
    run(report.id, async () => {
      try {
        await closeReport(report.id, newStatus);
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

  // Deletes what was reported. The reports stay open: closing them is the moderator's next step.
  function remove(report, request, text) {
    run(report.id, async () => {
      try {
        await request();
        setDeletingId(null);
        notify(`${text} Now resolve the report.`);
        refresh();
      } catch (err) {
        notify(errorText(err, "Could not delete it."), "error");
        if (err.status === 404 || err.status === 409) reload();
      }
    });
  }

  function removeComment(report) {
    if (!window.confirm("Delete this comment?")) return;
    remove(report, () => deleteComment(report.targetId), "Comment deleted.");
  }

  return (
    <Section title="Reports from users" count={rows ? data.total : undefined}>
      {openPhoto && <PhotoViewer photos={[openPhoto]} initialIndex={0} onClose={() => setOpenPhoto(null)} />}

      <p className="admin-hint admin-section-intro">
        Resolve a report once you have dealt with it, or dismiss it when nothing is wrong. Closing one doesn&apos;t change
        what was reported or close other reports about it. Open a review to moderate it.
        Administrators can ban a reported user in Users &amp; bans.
      </p>

      <div className="lens-tabs review-filters" role="group" aria-label="Show">
        {STATUSES.map((item) => (
          <button
            key={item.value}
            type="button"
            className={`lens-tab ${item.value === status ? "is-active" : ""}`}
            aria-pressed={item.value === status}
            onClick={() => setView({ status: item.value, page: 1 })}
          >
            <span className="lens-tab-name">{item.label}</span>
          </button>
        ))}
      </div>

      <LoadState loading={loading} reloading={reloading && !rows} error={error} errorMessage="Could not load the reports." />
      {rows?.length === 0 && !reloading && <EmptyNote>{STATUSES.find((item) => item.value === status).empty}</EmptyNote>}

      {rows?.length > 0 && (
        <ul className="admin-list">
          {rows.map((report) => (
            <ReportItem
              key={report.id}
              report={report}
              onOpenPhoto={setOpenPhoto}
              form={deletingId === report.id && (
                <ReasonForm
                  title="Delete this photo permanently?"
                  confirmLabel="Delete"
                  confirmIcon="trash"
                  danger
                  busy={isBusy(report.id)}
                  onConfirm={(reason) => remove(report, () => reviewPhoto(report.targetId, "deleted", reason), "Photo deleted.")}
                  onCancel={() => setDeletingId(null)}
                />
              )}
            >
              {status === "open" && (
                <>
                  <button type="button" className="ui-btn ui-btn-small ui-btn-primary" disabled={isBusy(report.id)} onClick={() => close(report, "resolved")}>
                    <Icon name="check" /> Resolve
                  </button>
                  <button type="button" className="ui-btn ui-btn-small" disabled={isBusy(report.id)} onClick={() => close(report, "dismissed")}>
                    <Icon name="close" /> Dismiss
                  </button>
                  {report.target && report.targetType === "comment" && (
                    <button type="button" className="ui-btn ui-btn-small ui-btn-danger" disabled={isBusy(report.id)} onClick={() => removeComment(report)}>
                      <Icon name="trash" /> Delete comment
                    </button>
                  )}
                  {report.target && report.targetType === "photo" && (
                    <button type="button" className="ui-btn ui-btn-small ui-btn-danger" disabled={isBusy(report.id)} onClick={() => setDeletingId(report.id)}>
                      <Icon name="trash" /> Delete photo
                    </button>
                  )}
                </>
              )}
            </ReportItem>
          ))}
        </ul>
      )}

      {rows && <Pager page={data.page} totalPages={Math.ceil(data.total / PER_PAGE)} onChange={(next) => setView({ status, page: next })} />}
    </Section>
  );
}
