import { Link, useLocation } from 'react-router-dom';
import Logo from './Logo.jsx';
import useMyPass from '../lib/useMyPass.js';

// Footer text for each event page. The links are shared on every page.
const BLURBS = {
  '/gaming': 'Book a one-hour gaming PC slot. 10 AM to 5 PM.',
  '/room': 'A 3D look inside the party room. Drag to turn, scroll to zoom.',
  '/terrace': 'The grill, the sauces and the music. Drag to turn, scroll to zoom.',
  '/order': 'Request what you want on the grill. Items are sorted by guest votes.',
  '/songs': 'Paste a YouTube or Spotify link and add it to the party playlist.',
  '/photos': 'Upload photos from the party and see what other guests shared.',
  '/feedback': 'Tell us how the BBQ was. Your answers help us make the next one better.',
};

const DEFAULT_BLURB = 'One-hour slots. 10 AM to 5 PM.';

const FOOTER_LINKS = [
  { to: '/room', label: '3D room' },
  { to: '/terrace', label: '3D terrace' },
  { to: '/gaming', label: 'Gaming slots' },
  { to: '/order', label: 'Order' },
  { to: '/songs', label: 'Songs' },
  { to: '/photos', label: 'Photos' },
  { to: '/feedback', label: 'Feedback' },
  { to: '/admin', label: 'Staff login' },
];

function blurbFor(pathname) {
  const key = Object.keys(BLURBS).find((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  return key ? BLURBS[key] : DEFAULT_BLURB;
}

export default function SiteFooter() {
  const { pathname } = useLocation();
  const { handleMyPass } = useMyPass();

  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div className="footer-brand">
          <Logo light />
          <p>{blurbFor(pathname)}</p>
        </div>
        <div className="footer-links">
          <a href={pathname === '/' ? '#find-pass' : '/pass'} onClick={handleMyPass}>
            My pass
          </a>
          {FOOTER_LINKS.map((link) => (
            <Link key={link.to} to={link.to}>
              {link.label}
            </Link>
          ))}
        </div>
      </div>
    </footer>
  );
}
