import { Link, useLocation } from 'react-router-dom';
import Logo from './Logo.jsx';

export default function SiteFooter() {
  const path = useLocation().pathname;
  const onRoomPage = path.startsWith('/room');
  const onTerracePage = path.startsWith('/terrace');

  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div className="footer-brand">
          <Logo light />
          <p>One-hour slots. 10 AM to 5 PM.</p>
        </div>
        <div className="footer-links">
          <Link to="/">Home</Link>
          {onRoomPage ? (
            <>
              <Link to="/gaming">Gaming slots</Link>
              <Link to="/terrace">3D terrace</Link>
            </>
          ) : onTerracePage ? (
            <>
              <Link to="/room">3D room</Link>
              <Link to="/gaming">Gaming slots</Link>
            </>
          ) : (
            <>
              <Link to="/room">3D room</Link>
              <Link to="/terrace">3D terrace</Link>
            </>
          )}
        </div>
      </div>
    </footer>
  );
}
