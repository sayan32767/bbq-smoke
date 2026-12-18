import { Link, useLocation } from 'react-router-dom';
import { Lock, Ticket } from 'lucide-react';
import Logo from './Logo.jsx';
import MobileMenu from './MobileMenu.jsx';
import useMyPass from '../lib/useMyPass.js';

export const NAV_LINKS = [
  { to: '/room', label: '3D room' },
  { to: '/terrace', label: '3D terrace' },
  { to: '/gaming', label: 'Gaming slots' },
  { to: '/order', label: 'Order' },
  { to: '/songs', label: 'Songs' },
  { to: '/photos', label: 'Photos' },
  { to: '/feedback', label: 'Feedback' },
];

// Shared event header. My pass shows on every event page; Staff login only on home.
export default function SiteHeader({ home = false }) {
  const { pathname } = useLocation();
  const { handleMyPass } = useMyPass();

  return (
    <header className="site-nav">
      <div className="container nav-inner">
        <div className="nav-brand-group">
          <MobileMenu />
          <Logo />
        </div>
        <nav className="nav-links" aria-label="Main navigation">
          {NAV_LINKS.map((item) => {
            const active = pathname === item.to || pathname.startsWith(`${item.to}/`);
            return (
              <Link key={item.to} to={item.to} className={active ? 'is-active' : ''} aria-current={active ? 'page' : undefined}>
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="nav-actions">
          {home ? (
            <Link className="nav-staff-link" to="/admin" aria-label="Staff login" title="Staff login">
              <Lock size={15} aria-hidden="true" />
              <span>Staff login</span>
            </Link>
          ) : null}
          <a
            className="btn btn-dark btn-sm my-pass-btn"
            href={home ? '#find-pass' : '/pass'}
            onClick={handleMyPass}
            aria-label="My pass"
          >
            <Ticket className="my-pass-icon" size={16} aria-hidden="true" />
            <span className="my-pass-text">My pass</span>
          </a>
        </div>
      </div>
    </header>
  );
}
