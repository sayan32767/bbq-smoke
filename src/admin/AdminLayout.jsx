import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ExternalLink,
  Gamepad2,
  History,
  Joystick,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareHeart,
  Music,
  ScanLine,
  Settings,
  ShoppingBasket,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import Logo from '../components/Logo.jsx';
import { useAuth } from '../auth.jsx';
import { useToast } from '../components/Toast.jsx';
import { api } from '../lib/api.js';
import chickenImage from '../assets/bbq-chicken.webp';

const NAV_ITEMS = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/guests', label: 'Guests', icon: Users },
  { to: '/admin/items', label: 'Items', icon: ShoppingBasket },
  { to: '/admin/payments', label: 'Payments', icon: Wallet },
  { to: '/admin/gaming', label: 'Gaming slots', icon: Gamepad2 },
  { to: '/admin/games', label: 'Games', icon: Joystick },
  { to: '/admin/songs', label: 'Songs', icon: Music },
  { to: '/admin/feedback', label: 'Feedback', icon: MessageSquareHeart },
  { to: '/admin/scanner', label: 'Scanner', icon: ScanLine, accent: true },
  { to: '/admin/activity', label: 'Activity', icon: History },
  { to: '/admin/settings', label: 'Event settings', icon: Settings },
];

export default function AdminLayout() {
  const [eventName, setEventName] = useState('Smoke & Sizzle BBQ');
  const [navOpen, setNavOpen] = useState(false);
  const { logout } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    setNavOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!navOpen) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') setNavOpen(false);
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [navOpen]);

  useEffect(() => {
    let active = true;
    api('/api/event')
      .then((data) => {
        if (active) setEventName(data.event?.eventName || 'Smoke & Sizzle BBQ');
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    try {
      await logout();
      navigate('/admin/login', { replace: true });
    } catch {
      notify('Could not sign out. Please try again.', 'error');
    }
  }

  return (
    <div className="admin-shell">
      <header className="admin-mobile-bar">
        <button
          type="button"
          className="admin-menu-toggle"
          aria-label={navOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={navOpen}
          aria-controls="admin-nav-drawer"
          onClick={() => setNavOpen((open) => !open)}
        >
          <Menu size={20} aria-hidden="true" />
        </button>
        <Logo light to="/admin" ariaLabel={`${eventName} — admin`} />
      </header>

      <div
        className={`admin-side-backdrop ${navOpen ? 'is-open' : ''}`}
        onClick={() => setNavOpen(false)}
        aria-hidden="true"
      />

      <aside id="admin-nav-drawer" className={`admin-side ${navOpen ? 'is-open' : ''}`}>
        <div className="admin-side-brand">
          <Logo light to="/admin" ariaLabel={`${eventName} — admin`} />
          <button type="button" className="admin-side-close" onClick={() => setNavOpen(false)} aria-label="Close menu">
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <nav className="admin-nav" aria-label="Admin navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setNavOpen(false)}
                className={({ isActive }) => `admin-nav-link ${isActive ? 'is-active' : ''} ${item.accent ? 'is-accent' : ''}`}
              >
                <Icon size={19} aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="admin-side-mascot" aria-hidden="true">
          <img src={chickenImage} alt="" />
          <span>The Manager</span>
        </div>

        <div className="admin-side-foot">
          <a href="/" target="_blank" rel="noreferrer" className="admin-side-link">
            <ExternalLink size={17} aria-hidden="true" />
            View event site
          </a>
          <button type="button" className="admin-side-link" onClick={handleLogout}>
            <LogOut size={17} aria-hidden="true" />
            Sign out
          </button>
        </div>
      </aside>

      <div className="admin-main">
        <Outlet />
      </div>
    </div>
  );
}
