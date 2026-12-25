import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getQueues } from "../../api/admin";
import { PageSkeleton } from "../../components/PhoneCard/PhoneCard";
import { useAuth } from "../../context/useAuth";
import BrandsTab from "./BrandsTab";
import BugsTab from "./BugsTab";
import CamerasTab from "./CamerasTab";
import MediaTab from "./MediaTab";
import ModelCodesTab from "./ModelCodesTab";
import OverviewTab from "./OverviewTab";
import PhonesTab from "./PhonesTab";
import ReportsTab from "./ReportsTab";
import ReviewsTab from "./ReviewsTab";
import UsersTab from "./UsersTab";
import { ROLE_LABELS, useAdminData } from "./adminUtils";
import "./AdminPanel.css";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "reports", label: "Reports", badge: (queues) => queues.reports },
  { id: "bugs", label: "Bugs", badge: (queues) => queues.bugReports },
  { id: "reviews", label: "Reviews", badge: (queues) => queues.reviews },
  { id: "cameras", label: "Camera submissions", badge: (queues) => queues.cameras },
  { id: "media", label: "Photos", badge: (queues) => queues.photos },
  { id: "phones", label: "Phones", badge: (queues) => queues.phones },
  { id: "codes", label: "Model codes" },
  { id: "brands", label: "Brands" },
  { id: "users", label: "Users & bans" },
];

const NOTICE_MS = 5000;

function AccessDenied({ loggedIn }) {
  return (
    <div className="forbidden-wrapper">
      <h1 className="forbidden-title">No access</h1>
      <p className="forbidden-text">
        The admin panel is for moderators and administrators.
      </p>
      <Link to={loggedIn ? "/" : "/login"} className="ui-btn ui-btn-primary">
        {loggedIn ? "Back to home" : "Sign in"}
      </Link>
    </div>
  );
}

export default function AdminPanel() {
  const { currentUser, loading: authLoading, isStaff, isAdmin } = useAuth();

  if (authLoading) {
    return <PageSkeleton />;
  }

  if (!isStaff) {
    return <AccessDenied loggedIn={Boolean(currentUser)} />;
  }

  return <StaffPanel currentUser={currentUser} isAdmin={isAdmin} />;
}

function StaffPanel({ currentUser, isAdmin }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = TABS.some((tab) => tab.id === searchParams.get("tab")) ? searchParams.get("tab") : "overview";

  const queues = useAdminData(getQueues);
  const [notice, setNotice] = useState(null);

  const notify = useCallback((text, type = "success") => {
    setNotice({ text, type, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  function openTab(id, params) {
    setSearchParams(id === "overview" ? {} : { tab: id, ...params });
    window.scrollTo(0, 0);
  }

  if (queues.error?.status === 401 || queues.error?.status === 403) {
    return <AccessDenied loggedIn />;
  }

  // The badges follow whatever a tab just changed.
  const tabProps = { isAdmin, notify, onChanged: queues.reload };

  return (
    <div className="admin-layout">
      <nav className="admin-sidebar" aria-label="Admin panel">
        <div className="admin-sidebar-title">
          {ROLE_LABELS[currentUser.role]} panel
        </div>
        {TABS.map((tab) => {
          const badge = queues.data && tab.badge?.(queues.data).count;

          return (
            <button
              key={tab.id}
              type="button"
              className={`admin-sidebar-btn ${activeTab === tab.id ? "active" : ""}`}
              aria-current={activeTab === tab.id ? "page" : undefined}
              onClick={() => openTab(tab.id)}
            >
              <span>{tab.label}</span>
              {badge > 0 && <span className="admin-badge">{badge}</span>}
            </button>
          );
        })}
      </nav>

      <main className="admin-main">
        <h1 className="admin-header">{TABS.find((tab) => tab.id === activeTab).label}</h1>

        {activeTab === "overview" && <OverviewTab queues={queues} isAdmin={isAdmin} onOpenTab={openTab} />}
        {activeTab === "reports" && <ReportsTab {...tabProps} />}
        {activeTab === "bugs" && <BugsTab {...tabProps} />}
        {activeTab === "reviews" && <ReviewsTab {...tabProps} />}
        {activeTab === "cameras" && <CamerasTab {...tabProps} />}
        {activeTab === "media" && <MediaTab {...tabProps} />}
        {activeTab === "phones" && <PhonesTab {...tabProps} />}
        {activeTab === "codes" && <ModelCodesTab {...tabProps} />}
        {activeTab === "brands" && <BrandsTab {...tabProps} />}
        {activeTab === "users" && <UsersTab {...tabProps} currentUser={currentUser} />}
      </main>

      {notice && (
        <div
          key={notice.id}
          className={`admin-toast ui-alert ${notice.type === "error" ? "ui-alert-error" : "ui-alert-success"}`}
          role={notice.type === "error" ? "alert" : "status"}
        >
          <span>{notice.text}</span>
          <button type="button" className="admin-toast-close" aria-label="Dismiss" onClick={() => setNotice(null)}>×</button>
        </div>
      )}
    </div>
  );
}
