import { Component } from "react";
import { Link, useLocation } from "react-router-dom";
import { crashDetails } from "../../utils/bugReport";

// A page that throws while rendering (or whose code can't be downloaded, e.g. after a deploy)
// shows this instead of leaving a blank window; the navbar and footer stay usable.
class ErrorBoundary extends Component {
  state = { crashed: false, crash: null };

  // The error itself may be anything, also undefined, so it isn't what tells that the page crashed.
  static getDerivedStateFromError(error) {
    return { crashed: true, crash: crashDetails(error) };
  }

  componentDidCatch(error, info) {
    console.error("Page crashed:", error, info.componentStack);
    this.setState({ crash: crashDetails(error, info.componentStack) });
  }

  render() {
    if (!this.state.crashed) return this.props.children;
    const { pathname } = this.props;

    return (
      <main className="page">
        <div className="page-narrow">
          <header className="page-header">
            <h1 className="page-title">Something went wrong</h1>
          </header>
          <p className="page-status page-status-error">This page could not be shown.</p>
          <div className="ui-actions">
            <button type="button" className="ui-btn" onClick={() => window.location.reload()}>Reload the page</button>
            {pathname !== "/report-bug" && (
              <Link className="ui-btn" to="/report-bug" state={{ page: pathname, crash: this.state.crash }}>Report this problem</Link>
            )}
          </div>
        </div>
      </main>
    );
  }
}

// A new address starts with a fresh boundary, so leaving a broken page works.
export default function RouteErrorBoundary({ children }) {
  const { pathname } = useLocation();
  return <ErrorBoundary key={pathname} pathname={pathname}>{children}</ErrorBoundary>;
}
