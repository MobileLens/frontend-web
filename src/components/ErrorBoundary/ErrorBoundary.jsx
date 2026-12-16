import { Component } from "react";
import { useLocation } from "react-router-dom";

// A page that throws while rendering (or whose code can't be downloaded, e.g. after a deploy)
// shows this instead of leaving a blank window; the navbar and footer stay usable.
class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Page crashed:", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <main className="page">
        <div className="page-narrow">
          <header className="page-header">
            <h1 className="page-title">Something went wrong</h1>
          </header>
          <p className="page-status page-status-error">This page could not be shown.</p>
          <div className="ui-actions">
            <button type="button" className="ui-btn" onClick={() => window.location.reload()}>Reload the page</button>
          </div>
        </div>
      </main>
    );
  }
}

// A new address starts with a fresh boundary, so leaving a broken page works.
export default function RouteErrorBoundary({ children }) {
  const { pathname } = useLocation();
  return <ErrorBoundary key={pathname}>{children}</ErrorBoundary>;
}
