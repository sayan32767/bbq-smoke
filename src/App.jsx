import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation, Link } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import Logo from './components/Logo.jsx';
import BackToTop from './components/BackToTop.jsx';
import HomePage from './pages/HomePage.jsx';
import PassPage from './pages/PassPage.jsx';
import LoginPage from './admin/LoginPage.jsx';
import AdminLayout from './admin/AdminLayout.jsx';
import OverviewPage from './admin/OverviewPage.jsx';
import GuestsPage from './admin/GuestsPage.jsx';
import ItemsPage from './admin/ItemsPage.jsx';
import PaymentsPage from './admin/PaymentsPage.jsx';
import GamingSlotsPage from './admin/GamingSlotsPage.jsx';
import GamesPage from './admin/GamesPage.jsx';
import ActivityPage from './admin/ActivityPage.jsx';
import SettingsPage from './admin/SettingsPage.jsx';
import AdminFeedbackPage from './admin/FeedbackPage.jsx';

const ScannerPage = lazy(() => import('./admin/ScannerPage.jsx'));
const RoomPage = lazy(() => import('./pages/RoomPage.jsx'));
const TerracePage = lazy(() => import('./pages/TerracePage.jsx'));
const GamingPage = lazy(() => import('./pages/GamingPage.jsx'));
const OrderPage = lazy(() => import('./pages/OrderPage.jsx'));
const SongsPage = lazy(() => import('./pages/SongsPage.jsx'));
const FeedbackPage = lazy(() => import('./pages/FeedbackPage.jsx'));
const PhotosPage = lazy(() => import('./pages/PhotosPage.jsx'));
import AdminSongsPage from './admin/SongsPage.jsx';

function RoomPageLoader() {
  return (
    <div className="page-loader">
      <Logo />
      <span className="spinner" aria-label="Loading the 3D room" />
      <p className="page-loader-note">Loading the room…</p>
    </div>
  );
}

function TerracePageLoader() {
  return (
    <div className="page-loader">
      <Logo />
      <span className="spinner" aria-label="Loading the 3D terrace" />
      <p className="page-loader-note">Loading the terrace…</p>
    </div>
  );
}

function GamingPageLoader() {
  return (
    <div className="page-loader">
      <Logo />
      <span className="spinner" aria-label="Loading the gaming slots" />
      <p className="page-loader-note">Loading the gaming slots…</p>
    </div>
  );
}

function ProtectedAdmin() {
  const { admin, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="admin-loading admin-loading-full">
        <span className="spinner" aria-label="Checking admin session" />
      </div>
    );
  }

  if (!admin) {
    return <Navigate to="/admin/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }

  return <Outlet />;
}

function NotFoundPage() {
  return (
    <div className="page-loader">
      <Logo />
      <p className="eyebrow">404 · Not found</p>
      <h1 className="state-title">This page was not found.</h1>
      <p className="state-text">The link is broken, or the page has moved.</p>
      <Link to="/" className="btn btn-primary">
        Back to the BBQ
      </Link>
    </div>
  );
}

export default function App() {
  return (
    <>
      <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/pass" element={<PassPage />} />
      <Route path="/pass/:token" element={<PassPage />} />
      <Route
        path="/room"
        element={
          <Suspense fallback={<RoomPageLoader />}>
            <RoomPage />
          </Suspense>
        }
      />
      <Route
        path="/terrace"
        element={
          <Suspense fallback={<TerracePageLoader />}>
            <TerracePage />
          </Suspense>
        }
      />
      <Route
        path="/gaming/*"
        element={
          <Suspense fallback={<GamingPageLoader />}>
            <GamingPage />
          </Suspense>
        }
      />
      <Route
        path="/order"
        element={
          <Suspense fallback={<GamingPageLoader />}>
            <OrderPage />
          </Suspense>
        }
      />
      <Route
        path="/songs"
        element={
          <Suspense fallback={<GamingPageLoader />}>
            <SongsPage />
          </Suspense>
        }
      />
      <Route
        path="/feedback"
        element={
          <Suspense fallback={<GamingPageLoader />}>
            <FeedbackPage />
          </Suspense>
        }
      />
      <Route
        path="/photos"
        element={
          <Suspense fallback={<GamingPageLoader />}>
            <PhotosPage />
          </Suspense>
        }
      />
      <Route path="/admin/login" element={<LoginPage />} />
      <Route path="/admin" element={<ProtectedAdmin />}>
        <Route element={<AdminLayout />}>
          <Route index element={<OverviewPage />} />
          <Route path="guests" element={<GuestsPage />} />
          <Route path="items" element={<ItemsPage />} />
          <Route path="payments" element={<PaymentsPage />} />
          <Route path="gaming" element={<GamingSlotsPage />} />
          <Route path="games" element={<GamesPage />} />
          <Route path="songs" element={<AdminSongsPage />} />
          <Route path="feedback" element={<AdminFeedbackPage />} />
          <Route
            path="scanner"
            element={
              <Suspense
                fallback={
                  <div className="admin-loading">
                    <span className="spinner" aria-label="Loading scanner" />
                  </div>
                }
              >
                <ScannerPage />
              </Suspense>
            }
          />
          <Route path="activity" element={<ActivityPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
      </Route>
      <Route path="*" element={<NotFoundPage />} />
      </Routes>
      <BackToTop />
    </>
  );
}
