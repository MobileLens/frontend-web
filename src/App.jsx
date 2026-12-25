import { lazy, Suspense } from "react";
import { createBrowserRouter, Navigate, Outlet, RouterProvider, useLocation, useParams, useSearchParams } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { UnreadProvider } from "./context/UnreadProvider";

import RouteErrorBoundary from "./components/ErrorBoundary/ErrorBoundary";
import Footer from "./components/Footer/Footer";
import Navbar from "./components/Navbar/Navbar";
import { PageSkeleton } from "./components/PhoneCard/PhoneCard";
import ScrollToTop from "./components/ScrollToTop/ScrollToTop";
import RouteMeta from "./seo/RouteMeta";

import Home from "./pages/Home/Home";
import PhoneBrowse from "./pages/PhoneBrowse/PhoneBrowse";
import NotFound from "./pages/NotFound/NotFound";
import PhoneSpecifications from "./pages/PhoneSpecifications/PhoneSpecifications";
// Never lazy: it has to open when a page's code can't be downloaded.
import ReportBug from "./pages/ReportBug/ReportBug";

// Split out so the first visit stays light: the main pages are in the first download, the others
// load on demand, and preloadPages fetches the common ones in the background right after.
const loadCompare = () => import("./pages/PhoneComparison/PhoneComparison");
const loadFavorites = () => import("./pages/Favorites/Favorites");
const loadAccount = () => import("./pages/Account/Account");
const loadLogin = () => import("./pages/Login/Login");
const loadRegister = () => import("./pages/Register/Register");
const loadReviewThread = () => import("./pages/ReviewThread/ReviewThread");

const PhoneComparison = lazy(loadCompare);
const Favorites = lazy(loadFavorites);
const Account = lazy(loadAccount);
const Login = lazy(loadLogin);
const Register = lazy(loadRegister);
const ReviewThread = lazy(loadReviewThread);
const ForgotPassword = lazy(() => import("./pages/ResetPassword/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword/ResetPassword"));
// The Markdown renderer and the admin panel are large and only some visitors need them.
const Review = lazy(() => import("./pages/Review/Review"));
const ReviewEditor = lazy(() => import("./pages/ReviewEditor/ReviewEditor"));
const Legal = lazy(() => import("./pages/Legal/Legal"));
const MyReviews = lazy(() => import("./pages/MyReviews/MyReviews"));
const Notifications = lazy(() => import("./pages/Notifications/Notifications"));
const AdminPanel = lazy(() => import("./pages/AdminPanel/AdminPanel"));

function preloadPages() {
  for (const load of [loadCompare, loadFavorites, loadAccount, loadLogin, loadRegister, loadReviewThread]) {
    load().catch(() => {});
  }
}

if ("requestIdleCallback" in window) {
  window.requestIdleCallback(preloadPages);
} else {
  setTimeout(preloadPages, 1500);
}

// Old search URL; searching now happens in the catalogue.
function SearchRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/browse${search}`} replace />;
}

// React Router reuses a page whose address only changes its parameter (/review/A → /review/B), so
// these pages are keyed by it: the new one starts empty instead of keeping the old one's state.
function ReviewPage() {
  const { reviewId } = useParams();
  return <Review key={reviewId} />;
}

function ReviewThreadPage() {
  const { phoneId } = useParams();
  return <ReviewThread key={phoneId} />;
}

// The editor loads a review by its id, or starts a new one about the ?phone= phone.
function ReviewEditorPage() {
  const { reviewId } = useParams();
  const [searchParams] = useSearchParams();
  return <ReviewEditor key={reviewId ?? `new|${searchParams.get("phone") ?? ""}`} />;
}

// What every page shares: the navbar and footer, and the page in between.
function Layout() {
  return (
    <>
      <ScrollToTop />
      <RouteMeta />
      <Navbar />

      <RouteErrorBoundary>
        <Suspense fallback={<PageSkeleton />}>
          <Outlet />
        </Suspense>
      </RouteErrorBoundary>

      <Footer />
    </>
  );
}

// A data router, so pages can use useBlocker (the review editor guards unsaved text with it).
const router = createBrowserRouter(
  [
    {
      element: <Layout />,
      children: [
        { path: "/", element: <Home /> },
        { path: "/register", element: <Register /> },
        { path: "/login", element: <Login /> },
        { path: "/forgot-password", element: <ForgotPassword /> },
        { path: "/reset-password", element: <ResetPassword /> },
        { path: "/search", element: <SearchRedirect /> },
        { path: "/browse", element: <PhoneBrowse /> },
        { path: "/phone/:phoneId", element: <PhoneSpecifications /> },
        { path: "/phone/:phoneId/reviews", element: <ReviewThreadPage /> },
        { path: "/review/new", element: <ReviewEditorPage /> },
        { path: "/review/:reviewId", element: <ReviewPage /> },
        { path: "/review/:reviewId/edit", element: <ReviewEditorPage /> },
        { path: "/reviews/mine", element: <MyReviews /> },
        { path: "/notifications", element: <Notifications /> },
        { path: "/compare", element: <PhoneComparison /> },
        { path: "/favorites", element: <Favorites /> },
        { path: "/account", element: <Account /> },
        { path: "/terms", element: <Legal kind="terms" /> },
        { path: "/privacy", element: <Legal kind="privacy" /> },
        { path: "/delete-account", element: <Legal kind="deleteAccount" /> },
        { path: "/report-bug", element: <ReportBug /> },
        { path: "/admin_panel", element: <AdminPanel /> },
        { path: "*", element: <NotFound /> },
      ],
    },
  ],
  { basename: import.meta.env.BASE_URL },
);

function App() {
  return (
    <AuthProvider>
      <UnreadProvider>
        <RouterProvider router={router} />
      </UnreadProvider>
    </AuthProvider>
  );
}

export default App;
