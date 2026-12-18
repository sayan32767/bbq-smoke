import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Box, Flame, Gamepad2, House, Images, Lock, Menu, MessageSquareHeart, Music, ShoppingBasket, Ticket, X } from 'lucide-react';
import Logo from './Logo.jsx';
import useMyPass from '../lib/useMyPass.js';

const MENU_LINKS = [
  { to: '/room', label: '3D room', icon: Box },
  { to: '/terrace', label: '3D terrace', icon: Flame },
  { to: '/gaming', label: 'Gaming slots', icon: Gamepad2 },
  { to: '/order', label: 'Order', icon: ShoppingBasket },
  { to: '/songs', label: 'Songs', icon: Music },
  { to: '/photos', label: 'Photos', icon: Images },
  { to: '/feedback', label: 'Feedback', icon: MessageSquareHeart },
];

// Left slide-out menu for event pages. Shows only on small screens.
export default function MobileMenu() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const { handleMyPass } = useMyPass();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') setOpen(false);
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function onMyPassClick(e) {
    setOpen(false);
    handleMyPass(e);
  }

  return (
    <>
      <button
        type="button"
        className="nav-toggle"
        aria-label={open ? 'Close menu' : 'Open menu'}
        aria-expanded={open}
        aria-controls="mobile-nav-drawer"
        onClick={() => setOpen((value) => !value)}
      >
        <Menu size={20} aria-hidden="true" />
      </button>

      <div
        className={`mobile-drawer-backdrop ${open ? 'is-open' : ''}`}
        onClick={() => setOpen(false)}
        aria-hidden="true"
      />
      <aside
        id="mobile-nav-drawer"
        className={`mobile-drawer ${open ? 'is-open' : ''}`}
        aria-label="Mobile navigation"
        aria-hidden={!open}
      >
        <div className="mobile-drawer-head">
          <Logo />
          <button type="button" className="mobile-drawer-close" onClick={() => setOpen(false)} aria-label="Close menu">
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <nav className="mobile-drawer-links" aria-label="Main navigation">
          <p className="mobile-drawer-eyebrow">Explore the party</p>

          <Link
            to="/"
            onClick={() => setOpen(false)}
            className={`mobile-drawer-link ${pathname === '/' ? 'is-active' : ''}`}
          >
            <span className="mobile-drawer-link-icon" aria-hidden="true">
              <House size={18} />
            </span>
            <span>Home</span>
          </Link>

          <a
            className="mobile-drawer-link"
            href={pathname === '/' ? '#find-pass' : '/pass'}
            onClick={onMyPassClick}
          >
            <span className="mobile-drawer-link-icon" aria-hidden="true">
              <Ticket size={18} />
            </span>
            <span>My pass</span>
          </a>

          {MENU_LINKS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.to || pathname.startsWith(`${item.to}/`);
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setOpen(false)}
                className={`mobile-drawer-link ${active ? 'is-active' : ''}`}
              >
                <span className="mobile-drawer-link-icon" aria-hidden="true">
                  <Icon size={18} />
                </span>
                <span>{item.label}</span>
              </Link>
            );
          })}

          <Link
            to="/admin"
            onClick={() => setOpen(false)}
            className={`mobile-drawer-link is-admin ${pathname.startsWith('/admin') ? 'is-active' : ''}`}
          >
            <span className="mobile-drawer-link-icon" aria-hidden="true">
              <Lock size={17} />
            </span>
            <span>Staff login</span>
          </Link>
        </nav>
      </aside>
    </>
  );
}
