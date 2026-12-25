import { useState } from "react";
import { Link } from "react-router-dom";
import {
  getAdminBans, getBugReports, getPendingCameras, getPendingMedia, getReports, getReviewQueue, getStaffActions,
} from "../../api/admin";
import { getCatalogue } from "../../api/smartphones";
import Icon from "../../components/Icon/Icon";
import { KIND_LABELS } from "../../utils/bugReport";
import { photoCameraLabel } from "../../utils/format";
import { reasonLabel, reportTarget } from "../../utils/moderation";
import { EmptyNote, LoadState, Section } from "./adminUi";
import { formatDateTime, phoneName, useAdminData } from "./adminUtils";
import { bansEndingSoon, decisionLines, reportedThings, timeSince, waitingSummary } from "./overview";

const PREVIEW_ROWS = 3;
const PREVIEW_PHOTOS = 6;
const DECISIONS_LOADED = 50; // more than shown, because repeated ones become one line
const DECISIONS_SHOWN = 8;

// title: a link to the thing when it has a page. since: when it started waiting.
function PreviewRow({ title, link, meta, since, now }) {
  return (
    <li className="admin-list-item overview-row">
      <div className="admin-list-main">
        {link
          ? <Link className="admin-list-title overview-row-title" to={link}>{title}</Link>
          : <span className="admin-list-title overview-row-title">{title}</span>}
        {meta && <div className="admin-meta">{meta}</div>}
      </div>
      {since && <time className="admin-meta" dateTime={since} title={formatDateTime(since)}>{timeSince(since, now)}</time>}
    </li>
  );
}

function reportRow(report) {
  const { kind, title, link } = reportTarget(report);
  return {
    title, link, since: report.createdAt,
    meta: [kind, reasonLabel(report.reason), report.reportCount > 1 && `${report.reportCount} reports`].filter(Boolean).join(" · "),
  };
}

// In the sidebar's order. key: the queue in the API's answer; load: its first items; row: how one is shown.
const QUEUES = [
  {
    key: "reports", tab: "reports", title: "Reports", open: "Open reports", row: reportRow,
    load: async () => reportedThings((await getReports("open", 1, 20)).data, PREVIEW_ROWS),
  },
  {
    key: "bugReports", tab: "bugs", title: "Bugs", open: "Open bugs",
    load: async () => (await getBugReports("open", "", 1, PREVIEW_ROWS)).data,
    row: (report) => ({
      title: report.description, since: report.createdAt,
      meta: [KIND_LABELS[report.kind] ?? report.kind, report.device].filter(Boolean).join(" · "),
    }),
  },
  {
    key: "reviews", tab: "reviews", title: "Reviews", open: "Open reviews",
    load: async () => (await getReviewQueue("pending", 1, PREVIEW_ROWS)).data,
    row: (review) => ({
      title: review.title, link: `/review/${review.id}`, since: review.updatedAt,
      meta: [(review.phones || []).map(phoneName).join(" vs "), `by ${review.authorName || "deleted user"}`].filter(Boolean).join(" · "),
    }),
  },
  {
    key: "cameras", tab: "cameras", title: "Camera submissions", open: "Open submissions",
    load: async () => (await getPendingCameras(1, PREVIEW_ROWS)).data,
    row: (camera) => ({
      title: phoneName(camera.phone), link: `/phone/${camera.smartphoneId}`, since: camera.submittedAt,
      meta: photoCameraLabel({ cameraType: camera.type, facing: camera.facing }),
    }),
  },
  {
    key: "photos", tab: "media", title: "Photos", open: "Open photos",
    load: async () => (await getPendingMedia(1, PREVIEW_PHOTOS)).data,
  },
  {
    key: "phones", tab: "phones", title: "Phones", open: "Open phones", params: { unverified: "1" },
    load: async () => (await getCatalogue({ verified: "false", sort: "name" }, PREVIEW_ROWS, { fresh: true })).data,
    row: (phone) => ({ title: phoneName(phone), link: `/phone/${phone.id}`, since: phone.createdAt }),
  },
];

function Queue({ queue, waiting, now, onOpenTab }) {
  const { data, loading, error } = useAdminData(queue.load);

  return (
    <Section
      title={queue.title}
      count={waiting.count}
      actions={(
        <>
          {waiting.oldestAt && <span className="admin-hint overview-oldest">Oldest: {timeSince(waiting.oldestAt, now)}</span>}
          <button type="button" className="ui-btn ui-btn-small" onClick={() => onOpenTab(queue.tab, queue.params)}>
            <Icon name="arrowRight" /> {queue.open}
          </button>
        </>
      )}
    >
      <LoadState loading={loading} error={error} errorMessage="Could not load the preview." />
      {data && (queue.row ? (
        <ul className="admin-list">
          {data.map((item) => <PreviewRow key={item.id} now={now} {...queue.row(item)} />)}
        </ul>
      ) : (
        <div className="overview-photos" aria-hidden="true">
          {data.map((photo) => <img key={photo.id} src={photo.thumbUrl || photo.url} alt="" loading="lazy" />)}
        </div>
      ))}
    </Section>
  );
}

async function loadWatched() {
  const [bans, hidden] = await Promise.all([getAdminBans(), getReviewQueue("hidden", 1, PREVIEW_ROWS)]);
  return { bans, hidden };
}

// Admins only. Nothing is shown while there is nothing to watch.
function Watched({ now, onOpenTab }) {
  const { data, error } = useAdminData(loadWatched);
  const ending = data ? bansEndingSoon(data.bans, now) : [];
  if (!error && ending.length === 0 && !data?.hidden.data.length) return null;

  return (
    <Section title="Keep an eye on">
      <LoadState error={error} errorMessage="Could not load bans and hidden reviews." />

      {ending.length > 0 && (
        <div className="overview-watched">
          <h3 className="ui-label">Bans ending within a week</h3>
          <ul className="admin-list">
            {ending.map((ban) => (
              <PreviewRow key={ban.id} now={now} title={ban.userName} meta={`${ban.reason} · ends ${formatDateTime(ban.expiresAt)}`} />
            ))}
          </ul>
          <button type="button" className="ui-btn ui-btn-small" onClick={() => onOpenTab("users")}><Icon name="arrowRight" /> Open users &amp; bans</button>
        </div>
      )}

      {data?.hidden.data.length > 0 && (
        <div className="overview-watched">
          <h3 className="ui-label">Hidden reviews ({data.hidden.total})</h3>
          <ul className="admin-list">
            {data.hidden.data.map((review) => (
              <PreviewRow key={review.id} now={now} title={review.title} link={`/review/${review.id}`} meta={`by ${review.authorName || "deleted user"}`} />
            ))}
          </ul>
          <button type="button" className="ui-btn ui-btn-small" onClick={() => onOpenTab("reviews")}><Icon name="arrowRight" /> Open reviews</button>
        </div>
      )}
    </Section>
  );
}

const loadDecisions = async () => decisionLines((await getStaffActions(1, DECISIONS_LOADED)).data).slice(0, DECISIONS_SHOWN);

function Decisions({ now }) {
  const { data, loading, error } = useAdminData(loadDecisions);

  return (
    <Section title="Recent decisions">
      <LoadState loading={loading} error={error} errorMessage="Could not load recent decisions." />
      {data?.length === 0 && <EmptyNote>No decisions in the last 90 days.</EmptyNote>}
      {data?.length > 0 && (
        <ul className="admin-list">
          {data.map((line) => (
            <li key={line.id} className="admin-list-item overview-row">
              <span className="admin-list-main overview-decision">
                <strong>{line.actor}</strong> {line.before}{" "}
                {line.link ? <Link className="text-link" to={line.link}>{line.name}</Link> : line.name}
                {line.after && ` ${line.after}`}
              </span>
              <time className="admin-meta" dateTime={line.createdAt} title={formatDateTime(line.createdAt)}>{timeSince(line.createdAt, now)} ago</time>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

// queues: { data, loading, error } of getQueues().
export default function OverviewTab({ queues, isAdmin, onOpenTab }) {
  const [now] = useState(() => Date.now());
  const waiting = queues.data;
  const clear = waiting ? QUEUES.filter((queue) => waiting[queue.key].count === 0) : [];

  return (
    <>
      <LoadState loading={queues.loading} error={queues.error} errorMessage="Could not count what is waiting. Open the tabs to see it." />

      {waiting && <p className="overview-summary">{waitingSummary(waiting, now)}</p>}
      {waiting && QUEUES.filter((queue) => waiting[queue.key].count > 0).map((queue) => (
        <Queue key={queue.key} queue={queue} waiting={waiting[queue.key]} now={now} onOpenTab={onOpenTab} />
      ))}
      {clear.length > 0 && clear.length < QUEUES.length && (
        <p className="overview-clear">
          <Icon name="check" /> All clear:
          {clear.map((queue) => (
            <button key={queue.key} type="button" className="text-link" onClick={() => onOpenTab(queue.tab)}>{queue.title}</button>
          ))}
        </p>
      )}

      {isAdmin && <Watched now={now} onOpenTab={onOpenTab} />}
      <Decisions now={now} />
    </>
  );
}
