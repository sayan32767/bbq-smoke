import { Link, useLocation } from 'react-router-dom';
import Logo from './Logo.jsx';

// Footer text and links for each event page.
const FOOTERS = {
  '/gaming': {
    blurb: 'Book a one-hour gaming PC slot. 10 AM to 5 PM.',
    links: [
      { to: '/', label: 'Home' },
      { to: '/room', label: '3D room' },
      { to: '/terrace', label: '3D terrace' },
      { to: '/order', label: 'Order food' },
      { to: '/songs', label: 'Song requests' },
    ],
  },
  '/room': {
    blurb: 'A 3D look inside the party room. Drag to turn, scroll to zoom.',
    links: [
      { to: '/', label: 'Home' },
      { to: '/gaming', label: 'Gaming slots' },
      { to: '/terrace', label: '3D terrace' },
      { to: '/order', label: 'Order food' },
      { to: '/songs', label: 'Song requests' },
    ],
  },
  '/terrace': {
    blurb: 'The grill, the sauces and the music. Drag to turn, scroll to zoom.',
    links: [
      { to: '/', label: 'Home' },
      { to: '/room', label: '3D room' },
      { to: '/gaming', label: 'Gaming slots' },
      { to: '/order', label: 'Order food' },
      { to: '/songs', label: 'Song requests' },
    ],
  },
  '/order': {
    blurb: 'Request what you want on the grill. Items are sorted by guest votes.',
    links: [
      { to: '/', label: 'Home' },
      { to: '/room', label: '3D room' },
      { to: '/terrace', label: '3D terrace' },
      { to: '/gaming', label: 'Gaming slots' },
      { to: '/songs', label: 'Song requests' },
    ],
  },
  '/songs': {
    blurb: 'Paste a YouTube or Spotify link and add it to the party playlist.',
    links: [
      { to: '/', label: 'Home' },
      { to: '/order', label: 'Order food' },
      { to: '/gaming', label: 'Gaming slots' },
      { to: '/room', label: '3D room' },
      { to: '/terrace', label: '3D terrace' },
    ],
  },
  '/feedback': {
    blurb: 'Tell us how the BBQ was. Your answers help us make the next one better.',
    links: [
      { to: '/', label: 'Home' },
      { to: '/order', label: 'Order food' },
      { to: '/songs', label: 'Song requests' },
      { to: '/gaming', label: 'Gaming slots' },
      { to: '/terrace', label: '3D terrace' },
    ],
  },
};

const DEFAULT_FOOTER = {
  blurb: 'One-hour slots. 10 AM to 5 PM.',
  links: [
    { to: '/', label: 'Home' },
    { to: '/room', label: '3D room' },
    { to: '/terrace', label: '3D terrace' },
  ],
};

function footerFor(pathname) {
  const key = Object.keys(FOOTERS).find((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  return key ? FOOTERS[key] : DEFAULT_FOOTER;
}

export default function SiteFooter() {
  const { pathname } = useLocation();
  const footer = footerFor(pathname);

  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div className="footer-brand">
          <Logo light />
          <p>{footer.blurb}</p>
        </div>
        <div className="footer-links">
          {footer.links.map((link) => (
            <Link key={link.to} to={link.to}>
              {link.label}
            </Link>
          ))}
        </div>
      </div>
    </footer>
  );
}
