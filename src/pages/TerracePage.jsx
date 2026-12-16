import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, DoorOpen, Flame } from 'lucide-react';
import Logo from '../components/Logo.jsx';
import TerraceScene from '../components/TerraceScene.jsx';
import SiteFooter from '../components/SiteFooter.jsx';

export default function TerracePage() {
  useEffect(() => {
    document.title = 'The terrace · 3D view · Smoke & Sizzle BBQ';
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="home room-page terrace-page">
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
          <p className="eyebrow">The terrace · 3D view</p>
          <h1>
            Where the <em>barbecue happens.</em>
          </h1>
          <p>Drag to turn the terrace. Scroll to zoom.</p>
        </div>

        <section className="room-stage" aria-label="3D terrace">
          <TerraceScene />
          <p className="room-hint">Drag to turn · Scroll to zoom</p>
        </section>

        <p className="room-next">
          <Flame size={17} aria-hidden="true" />
          <span>The grill, the sauces, and the music all happen here.</span>
        </p>

        <p className="room-next">
          <DoorOpen size={17} aria-hidden="true" />
          <span>Want to see the room? Take a tour of the 3D room.</span>
          <Link className="text-link" to="/room">
            3D room tour
          </Link>
        </p>
      </main>

      <SiteFooter />
    </div>
  );
}
