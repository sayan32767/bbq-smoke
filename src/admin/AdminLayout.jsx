import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  ExternalLink,
  Gamepad2,
  History,
  Joystick,
  LayoutDashboard,
  LogOut,
  MessageSquareHeart,
  Music,
  ScanLine,
  Settings,
  ShoppingBasket,
  Users,
  Wallet,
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
  const { logout } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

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
      <aside className="admin-side">
        <div className="admin-side-brand">
          <Logo light to="/admin" ariaLabel={`${eventName} — admin`} />
        </div>

        <nav className="admin-nav" aria-label="Admin navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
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
