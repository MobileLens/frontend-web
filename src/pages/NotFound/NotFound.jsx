import { Link } from "react-router-dom";

// Any address no route matches, instead of an empty page between the navbar and the footer.
export default function NotFound() {
  return (
    <main className="page">
      <div className="page-narrow">
        <header className="page-header">
          <h1 className="page-title">Page not found</h1>
        </header>
        <p className="page-status">
          There&apos;s nothing at this address. Go to the <Link to="/" className="text-link">home page</Link> or
          browse the <Link to="/browse" className="text-link">phone catalogue</Link>.
        </p>
      </div>
    </main>
  );
}
