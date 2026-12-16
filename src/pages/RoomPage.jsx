import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Gamepad2 } from 'lucide-react';
import Logo from '../components/Logo.jsx';
import RoomScene from '../components/RoomScene.jsx';
import SiteFooter from '../components/SiteFooter.jsx';

export default function RoomPage() {
  useEffect(() => {
    document.title = 'The room · 3D view · Smoke & Sizzle BBQ';
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="home room-page">
      <header className="site-nav">
        <div className="container nav-inner">
          <Logo />
          <Link className="btn btn-dark btn-sm" to="/">
            <ArrowLeft size={16} aria-hidden="true" />
            Home
          </Link>
        </div>
      </header>

      <main className="room-main container">
        <div className="room-head">
          <p className="eyebrow">The room · 3D view</p>
          <h1>
            Look around <em>the room.</em>
          </h1>
          <p>Drag to turn the room. Scroll to zoom.</p>
        </div>

        <section className="room-stage" aria-label="3D room">
          <RoomScene />
          <p className="room-hint">Drag to turn · Scroll to zoom</p>
        </section>

        <p className="room-next">
          <Gamepad2 size={17} aria-hidden="true" />
          <span>Want to play? Book a one-hour slot on the gaming PC.</span>
          <Link className="text-link" to="/gaming">
            Gaming slots
          </Link>
        </p>
      </main>

      <SiteFooter />
    </div>
  );
}
