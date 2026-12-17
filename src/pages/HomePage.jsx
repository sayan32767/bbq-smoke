import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Box,
  CalendarPlus,
  Clock,
  CupSoda,
  Drumstick,
  ExternalLink,
  Flame,
  Gamepad2,
  Lock,
  MapPin,
  Menu,
  PartyPopper,
  QrCode,
  ScanLine,
  ShieldCheck,
  Shirt,
  Sparkles,
  Ticket,
  X,
} from 'lucide-react';
import Logo from '../components/Logo.jsx';
import { api, eventLocationLabel, extractPassCode, formatDate, formatTimeRange, mapLinkFor } from '../lib/api.js';
import crewImage from '../assets/bbq-crew.webp';
import chickenImage from '../assets/bbq-chicken.webp';
import posterImage from '../assets/bbq-poster.webp';
import grillImage from '../assets/bbq-grill.webp';
import coalsImage from '../assets/bbq-coals.webp';
import fireImage from '../assets/bbq-fire.webp';
import smokeImage from '../assets/bbq-smoke.webp';

const NAV_LINKS = [
  { to: '/room', label: '3D room' },
  { to: '/terrace', label: '3D terrace' },
  { to: '/gaming', label: 'Gaming slots' },
  { to: '/order', label: 'Order' },
  { to: '/songs', label: 'Songs' },
  { to: '/feedback', label: 'Feedback' },
];

const MENU_LINKS = [
  { href: '#find-pass', label: 'My pass' },
  { to: '/room', label: '3D room' },
  { to: '/terrace', label: '3D terrace' },
  { to: '/gaming', label: 'Gaming slots' },
  { to: '/order', label: 'Order' },
  { to: '/songs', label: 'Songs' },
  { to: '/feedback', label: 'Feedback' },
  { to: '/admin', label: 'Staff login' },
];

const MARQUEE_ITEMS = [
  'GRILL MASTER SPECIAL',
  "HE'S ON THE GRILL",
  'THE CHICKEN HAS A FACE',
  'ONE PASS PER PERSON',
  'NO PASS, NO ENTRY',
  'MUSIC, FOOD AND FRIENDS',
];

const LORE_CARDS = [
  {
    number: '01',
    className: 'lore-card-chicken',
    image: chickenImage,
    alt: 'A very serious chicken with a human face, standing with three smaller chicks that also have human faces',
    sticker: 'THE MANAGER',
    title: 'Meet the Manager.',
    text: 'Yes, the chicken has a human face. No, we cannot explain it. Just bring your pass.',
  },
  {
    number: '02',
    className: 'lore-card-poster',
    image: posterImage,
    alt: 'Barbecue party poster showing the grill master’s face on a grill with the words He’s on the grill',
    sticker: 'FROM THE POSTER',
    title: 'Grill Master Special.',
    text: 'The poster puts the grill master on the grill instead of the chicken. The date on the poster is a joke — use the real date at the top of this page.',
  },
  {
    number: '03',
    className: 'lore-card-grill',
    image: grillImage,
    alt: 'Skewers of colourful grilled food on a barbecue with hot coals',
    sticker: 'FRESH OFF THE GRILL',
    title: 'Skewers, done right.',
    text: 'Charred edges, plenty of spice. The green ones are vegetables — balance, of a sort.',
  },
  {
    number: '04',
    className: 'lore-card-crew',
    image: crewImage,
    alt: 'The barbecue crew posing together for a group photo at night',
    sticker: 'THE CREW',
    title: 'The crew.',
    text: 'The whole crew, before the posing-with-a-QR part started. Still no explanation for the chicken picture.',
  },
];

const STEPS = [
  {
    number: '1',
    icon: QrCode,
    title: 'Catch your pass',
    text: 'Every guest gets a personal pass with a unique QR code. Your name is on it.',
  },
  {
    number: '2',
    icon: ScanLine,
    title: 'Show up hungry',
    text: 'Keep the pass on your phone or print it. Staff scans the QR once at the gate. A screenshot works too.',
  },
  {
    number: '3',
    icon: ShieldCheck,
    title: 'Come on in',
    text: 'A valid, unused pass gets you in. A used, revoked or unknown pass will be turned away.',
  },
];

const BRING_ITEMS = [
  {
    icon: Ticket,
    title: 'Your pass',
    text: 'On your phone or printed. Show the QR code at the gate.',
  },
  {
    icon: Drumstick,
    title: 'An appetite',
    text: 'The grill will be on all day. Come hungry.',
  },
  {
    icon: Shirt,
    title: 'Comfortable clothes',
    text: 'Wear whatever you like.',
  },
];

function eventCountdown(event) {
  if (!event?.date) return '';
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (event.date > todayStr) {
    const [y, m, d] = event.date.split('-').map(Number);
    const target = new Date(y, m - 1, d);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const days = Math.round((target - today) / 86400000);
    return days === 1 ? 'Tomorrow' : `${days} days to go`;
  }
  if (event.date === todayStr) {
    return 'Happening today';
  }
  return '';
}

export default function HomePage() {
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [passInput, setPassInput] = useState('');
  const [checkingPass, setCheckingPass] = useState(false);
  const [passError, setPassError] = useState('');
  const [navOpen, setNavOpen] = useState(false);
  const navigate = useNavigate();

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

  async function handleMyPassClick(e) {
    if (checkingPass) {
      e.preventDefault();
      return;
    }
    let saved = '';
    try {
      saved = window.localStorage.getItem('bbq_pass_code') || '';
    } catch {
      saved = '';
    }
    if (!saved) return;
    e.preventDefault();
    setCheckingPass(true);
    try {
      await api('/api/gaming/verify', { method: 'POST', body: { code: saved } });
      navigate(`/pass/${encodeURIComponent(saved)}`);
    } catch {
      try {
        window.localStorage.removeItem('bbq_pass_code');
      } catch {
        // ignore
      }
      document.getElementById('find-pass')?.scrollIntoView({ behavior: 'smooth' });
    } finally {
      setCheckingPass(false);
    }
  }

  useEffect(() => {
    let active = true;
    api('/api/event')
      .then((data) => {
        if (active) setEvent(data.event);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (event?.eventName) document.title = event.eventName;
  }, [event]);

  function handleFindPass(e) {
    e.preventDefault();
    const code = extractPassCode(passInput);
    if (!code) {
      setPassError('Enter the pass code printed on your pass.');
      return;
    }
    setPassError('');
    navigate(`/pass/${encodeURIComponent(code)}`);
  }

  if (loading) {
    return (
      <div className="page-loader">
        <Logo />
        <span className="spinner" aria-label="Loading event" />
        <p className="page-loader-note">Loading…</p>
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="page-loader">
        <Logo />
        <h1 className="state-title">This page could not load.</h1>
        <p className="state-text">{error || 'Event details could not be loaded.'}</p>
        <button type="button" className="btn btn-dark" onClick={() => window.location.reload()}>
          Try again
        </button>
      </div>
    );
  }

  const words = event.eventName.trim().split(/\s+/);
  const leadWords = words.slice(0, -1).join(' ');
  const lastWord = words[words.length - 1];
  const venue = event.venueName || 'Location to be announced';
  const place = eventLocationLabel(event);
  const hasLocation = Boolean(event.venueName || event.address);
  const mapLink = mapLinkFor(event);

  return (
    <div className="home">
      <header className="site-nav">
        <div className="container nav-inner">
          <div className="nav-brand-group">
            <button
              type="button"
              className="nav-toggle"
              aria-label={navOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={navOpen}
              aria-controls="mobile-nav-drawer"
              onClick={() => setNavOpen((open) => !open)}
            >
              <Menu size={20} aria-hidden="true" />
            </button>
            <Logo />
          </div>
          <nav className="nav-links" aria-label="Main navigation">
            {NAV_LINKS.map((item) => (
              <Link key={item.to} to={item.to}>
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="nav-actions">
            <Link className="nav-staff-link" to="/admin" aria-label="Staff login" title="Staff login">
              <Lock size={15} aria-hidden="true" />
              <span>Staff login</span>
            </Link>
            <a
              className={`btn btn-dark btn-sm ${checkingPass ? 'is-checking' : ''}`}
              href="#find-pass"
              onClick={handleMyPassClick}
              aria-busy={checkingPass}
            >
              {checkingPass ? (
                <span className="spinner my-pass-spinner" style={{ width: '14px', height: '14px', borderWidth: '2px' }} aria-hidden="true" />
              ) : (
                <Ticket className="my-pass-icon" size={16} aria-hidden="true" />
              )}
              <span className="my-pass-text">{checkingPass ? 'Checking…' : 'My pass'}</span>
            </a>
          </div>
        </div>
      </header>

      <div
        className={`mobile-drawer-backdrop ${navOpen ? 'is-open' : ''}`}
        onClick={() => setNavOpen(false)}
        aria-hidden="true"
      />
      <aside
        id="mobile-nav-drawer"
        className={`mobile-drawer ${navOpen ? 'is-open' : ''}`}
        aria-label="Mobile navigation"
        aria-hidden={!navOpen}
      >
        <div className="mobile-drawer-head">
          <Logo />
          <button type="button" className="mobile-drawer-close" onClick={() => setNavOpen(false)} aria-label="Close menu">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <nav className="mobile-drawer-links" aria-label="Main navigation">
          {MENU_LINKS.map((item) =>
            item.href ? (
              <a key={item.href} href={item.href} onClick={() => setNavOpen(false)}>
                {item.label}
              </a>
            ) : (
              <Link key={item.to} to={item.to} onClick={() => setNavOpen(false)}>
                {item.label}
              </Link>
            )
          )}
        </nav>
      </aside>

      <main>
        <section className="hero">
          <div className="hero-blob hero-blob-one" aria-hidden="true" />
          <div className="hero-blob hero-blob-two" aria-hidden="true" />
          <div className="container hero-grid">
            <div className="hero-copy">
              <div className="hero-kicker">
                <Sparkles size={15} aria-hidden="true" />
                A barbecue party · Pass required{eventCountdown(event) ? ` · ${eventCountdown(event)}` : ''}
              </div>
              <h1 className="hero-title">
                {leadWords ? <span>{leadWords} </span> : null}
                <em>{lastWord}</em>
              </h1>
              <p className="hero-tagline">{event.tagline || 'Good food and cold drinks.'}</p>
              <p className="hero-desc">
                {event.description ||
                  'A barbecue with friends, fresh off the grill. Bring your personal pass and come hungry.'}
              </p>

              <div className="hero-facts">
                <div className="hero-fact">
                  <span className="hero-fact-icon">
                    <CalendarPlus size={20} aria-hidden="true" />
                  </span>
                  <div>
                    <small>Date</small>
                    <strong>{formatDate(event.date, 'long')}</strong>
                  </div>
                </div>
                <div className="hero-fact">
                  <span className="hero-fact-icon">
                    <Clock size={20} aria-hidden="true" />
                  </span>
                  <div>
                    <small>Time</small>
                    <strong>{formatTimeRange(event)}</strong>
                  </div>
                </div>
                <div className="hero-fact">
                  <span className="hero-fact-icon">
                    <MapPin size={20} aria-hidden="true" />
                  </span>
                  <div>
                    <small>{hasLocation ? 'Venue' : 'Venue to be announced'}</small>
                    <strong>{venue}</strong>
                  </div>
                </div>
              </div>

              <div className="hero-actions">
                <a className="btn btn-primary btn-lg" href="#find-pass">
                  <Ticket size={19} aria-hidden="true" />
                  Unlock my pass
                </a>
                <a className="btn btn-ghost btn-lg" href="/api/event/calendar.ics">
                  <CalendarPlus size={19} aria-hidden="true" />
                  Add to calendar
                </a>
              </div>
              <p className="hero-fineprint">
                <ShieldCheck size={16} aria-hidden="true" />
                No pass, no entry.
              </p>
            </div>

            <div className="hero-visual">
              <div className="hero-photo-frame">
                <span className="hero-tape hero-tape-left" aria-hidden="true" />
                <span className="hero-tape hero-tape-right" aria-hidden="true" />
                <img src={crewImage} alt="The barbecue crew posing together for a group photo at night" />
                <div className="hero-photo-caption">
                  <span className="caption-badge">
                    <Flame size={15} aria-hidden="true" />
                    The crew
                  </span>
                  <span className="caption-text">The whole crew, together.</span>
                </div>
              </div>
              <div className="hero-sticker" aria-hidden="true">
                <span>SMOKE & SIZZLE</span>
                <strong>BBQ Party</strong>
                <small>BBQ · 2026</small>
              </div>
              <div className="hero-date-chip">
                <span>{formatDate(event.date, 'monthDay')}</span>
                {event.date ? <small>{new Date(`${event.date}T00:00:00`).getFullYear()}</small> : null}
              </div>
              <div className="hero-mascot" aria-hidden="true">
                <img src={chickenImage} alt="" />
                <span>The Manager</span>
              </div>
              <Flame className="hero-doodle" size={58} aria-hidden="true" />
            </div>
          </div>
        </section>

        <div className="marquee" aria-hidden="true">
          <div className="marquee-track">
            {[0, 1].map((copy) => (
              <div className="marquee-group" key={copy}>
                {MARQUEE_ITEMS.map((item) => (
                  <span className="marquee-pair" key={`${copy}-${item}`}>
                    <span>{item}</span>
                    <i />
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>

        <section className="section details-section" id="details">
          <div className="container">
            <div className="section-head">
              <div>
                <p className="eyebrow">The details</p>
                <h2>
                  Date, time
                  <br />
                  <em>and place.</em>
                </h2>
              </div>
              <p className="section-lead">
                {event.hostName ? `${event.hostName} is hosting this barbecue.` : 'We are hosting this barbecue.'} Here are
                the important details.
              </p>
            </div>

            <div className="details-grid">
              <article className="detail-card detail-card-when">
                <span className="detail-label">When</span>
                <CalendarPlus size={28} aria-hidden="true" />
                <h3>{formatDate(event.date, 'long')}</h3>
                <p>{formatTimeRange(event)}. Come hungry.</p>
                <a className="text-link" href="/api/event/calendar.ics">
                  Add to calendar <ArrowRight size={15} aria-hidden="true" />
                </a>
              </article>

              <article className="detail-card detail-card-where">
                <span className="detail-label">Where</span>
                <MapPin size={28} aria-hidden="true" />
                <h3>{venue}</h3>
                {event.address ? <p>{place}</p> : null}
                {!hasLocation ? (
                  <p>The exact venue will be added before the day. Check back soon.</p>
                ) : (
                  <p>Bring yourself and your pass.</p>
                )}
                {mapLink ? (
                  <a className="text-link" href={mapLink} target="_blank" rel="noreferrer">
                    Open in maps <ExternalLink size={14} aria-hidden="true" />
                  </a>
                ) : null}
              </article>

              <article className="detail-card detail-card-small">
                <span className="detail-icon">
                  <Shirt size={22} aria-hidden="true" />
                </span>
                <div>
                  <span className="detail-label">Dress code</span>
                  <h3>{event.dressCode || 'Come as you are.'}</h3>
                </div>
              </article>

              <article className="detail-card detail-card-small">
                <span className="detail-icon">
                  <CupSoda size={22} aria-hidden="true" />
                </span>
                <div>
                  <span className="detail-label">Come for</span>
                  <h3>Smoke, snacks and cold drinks.</h3>
                </div>
              </article>
            </div>
          </div>
        </section>

        <section className="bring-section" aria-labelledby="bring-title">
          <div className="container">
            <div className="bring-card">
              <div className="bring-copy">
                <p className="eyebrow bring-eyebrow">
                  <Ticket size={14} aria-hidden="true" />
                  What to bring
                </p>
                <h2 id="bring-title">
                  Just your pass
                  <br />
                  <em>and an appetite.</em>
                </h2>
                <p>
                  Come as you are, and come hungry. The grill will be on all day. Bring your pass, keep it on your
                  phone or print it, and show it at the gate.
                </p>
              </div>

              <div className="bring-panel">
                <div className="bring-panel-top">
                  <span className="bring-badge">CHECKLIST</span>
                  <span className="bring-count">3 THINGS</span>
                </div>
                <ul className="bring-list">
                  {BRING_ITEMS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <li className="bring-item" key={item.title}>
                        <span className="bring-icon">
                          <Icon size={19} aria-hidden="true" />
                        </span>
                        <div>
                          <strong>{item.title}</strong>
                          <p>{item.text}</p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <div className="bring-panel-foot">
                  <span>ONE PASS PER GUEST</span>
                  <span>ONE SCAN ONLY</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="section explore-section" id="more" aria-labelledby="explore-title">
          <div className="container">
            <div className="section-head">
              <div>
                <p className="eyebrow">More at the party</p>
                <h2 id="explore-title">
                  Look around the room.
                  <br />
                  <em>See the terrace. Book the gaming PC.</em>
                </h2>
              </div>
              <p className="section-lead">
                Three things to try: a 3D view of the host’s bedroom, the terrace where the barbecue happens, and
                one-hour gaming slots from 10 AM to 5 PM.
              </p>
            </div>

            <div className="explore-grid">
              <article className="explore-card explore-card-room">
                <span className="explore-icon">
                  <Box size={26} aria-hidden="true" />
                </span>
                <p className="explore-kicker">3D room view</p>
                <h3>Step into the host’s room.</h3>
                <p>See the bedroom in 3D. Drag to turn the room. Scroll to zoom.</p>
                <Link className="btn btn-dark" to="/room">
                  Open the 3D room
                  <ArrowRight size={17} aria-hidden="true" />
                </Link>
              </article>

              <article className="explore-card explore-card-terrace">
                <span className="explore-icon">
                  <Flame size={26} aria-hidden="true" />
                </span>
                <p className="explore-kicker">3D terrace view</p>
                <h3>See where the barbecue happens.</h3>
                <p>The grill, the sauce table, and the speaker. Drag to turn. Scroll to zoom.</p>
                <Link className="btn btn-dark" to="/terrace">
                  Open the 3D terrace
                  <ArrowRight size={17} aria-hidden="true" />
                </Link>
              </article>

              <article className="explore-card explore-card-gaming">
                <span className="explore-icon">
                  <Gamepad2 size={26} aria-hidden="true" />
                </span>
                <p className="explore-kicker">Gaming PC · 10 AM to 5 PM</p>
                <h3>Book a one-hour gaming slot.</h3>
                <p>Pick a time and a game. A booked slot turns grey for everyone. You need a valid guest pass to book.</p>
                <Link className="btn btn-primary" to="/gaming">
                  Book a gaming slot
                  <ArrowRight size={17} aria-hidden="true" />
                </Link>
              </article>
            </div>
          </div>
        </section>

        <section className="section menu-section" id="menu">
          <div className="container">
            <div className="section-head section-head-light">
              <div>
                <p className="eyebrow">The pictures</p>
                <h2>
                  Yes, these pictures are real.
                  <br />
                  <em>We know.</em>
                </h2>
              </div>
              <p className="section-lead">
                Yes, that is a chicken with a face. Yes, that is the grill master on a grill. We cannot explain either one.
              </p>
            </div>

            <div className="lore-grid">
              {LORE_CARDS.map((card) => (
                <article className={`lore-card ${card.className}`} key={card.number}>
                  <div className="lore-media">
                    <img src={card.image} alt={card.alt} loading="lazy" />
                    <span className="lore-sticker">{card.sticker}</span>
                  </div>
                  <div className="lore-copy">
                    <span className="lore-number">{card.number} / FROM THE ALBUM</span>
                    <h3>{card.title}</h3>
                    <p>{card.text}</p>
                  </div>
                </article>
              ))}
            </div>

            <div className="grill-cam">
              <div className="grill-cam-head">
                <span className="grill-cam-label">FROM THE GRILL</span>
                <p>
                  No filters. Real smoke, real skewers.
                </p>
              </div>
              <div className="grill-cam-grid">
                <figure className="grill-shot grill-shot-coals">
                  <div className="grill-shot-img">
                    <img src={coalsImage} alt="Chicken skewers cooking over glowing red coals on a grill" loading="lazy" />
                    <span>GRILL CAM 01</span>
                  </div>
                  <figcaption>Just one piece, he said.</figcaption>
                </figure>
                <figure className="grill-shot grill-shot-fire">
                  <div className="grill-shot-img">
                    <img src={fireImage} alt="A full grill of skewers cooking over hot coals at night" loading="lazy" />
                    <span>GRILL CAM 02</span>
                  </div>
                  <figcaption>A full grill, fresh off the coals.</figcaption>
                </figure>
                <figure className="grill-shot grill-shot-smoke">
                  <div className="grill-shot-img">
                    <img src={smokeImage} alt="A hand turning skewers on a smoky grill next to a bright fire" loading="lazy" />
                    <span>GRILL CAM 03</span>
                  </div>
                  <figcaption>Turning the skewers by hand, over an open fire.</figcaption>
                </figure>
              </div>
            </div>
          </div>
        </section>

        <section className="section entry-section" id="entry">
          <div className="container entry-layout">
            <div className="entry-copy">
              <p className="eyebrow">How the gate works</p>
              <h2>
                Your pass gets you in. It is
                <br />
                <em>the ticket.</em>
              </h2>
              <p className="section-lead">
                One personal QR pass per guest. One scan. No pass, no entry.
              </p>

              <div className="entry-steps">
                {STEPS.map((step) => {
                  const Icon = step.icon;
                  return (
                    <article className="entry-step" key={step.number}>
                      <span className="entry-step-number">{step.number}</span>
                      <span className="entry-step-icon">
                        <Icon size={21} aria-hidden="true" />
                      </span>
                      <div>
                        <h3>{step.title}</h3>
                        <p>{step.text}</p>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>

            <aside className="pass-finder" id="find-pass">
              <div className="pass-finder-ticket">
                <div className="finder-stub">
                  <QrCode size={44} strokeWidth={1.5} aria-hidden="true" />
                  <span>YOUR PASS</span>
                </div>
                <div className="finder-main">
                  <p className="eyebrow">Already invited?</p>
                  <h2>Unlock your pass</h2>
                  <p>Paste the pass code printed under the QR on your pass. You can also paste the full pass link.</p>
                  <form onSubmit={handleFindPass} noValidate>
                    <label className="sr-only" htmlFor="pass-code">
                      Pass code
                    </label>
                    <div className="finder-input-row">
                      <input
                        id="pass-code"
                        type="text"
                        value={passInput}
                        onChange={(e) => {
                          setPassInput(e.target.value);
                          if (passError) setPassError('');
                        }}
                        placeholder="Paste your code here"
                        autoComplete="off"
                        spellCheck="false"
                        aria-invalid={Boolean(passError)}
                        aria-describedby={passError ? 'pass-code-error' : undefined}
                      />
                      <button type="submit" className="btn btn-primary" aria-label="Open my pass">
                        <ArrowRight size={19} aria-hidden="true" />
                      </button>
                    </div>
                    {passError ? (
                      <p className="field-error" id="pass-code-error" role="alert">
                        {passError}
                      </p>
                    ) : null}
                  </form>
                  <p className="finder-note">
                    <PartyPopper size={15} aria-hidden="true" />
                    Your pass gets you in. It is personal. Do not share it — it only works once.
                  </p>
                </div>
              </div>
              {event.rsvpContact ? (
                <p className="finder-contact">
                  Lost your code? Contact the host at <strong>{event.rsvpContact}</strong>.
                </p>
              ) : (
                <p className="finder-contact">
                  Lost your code? Ask the host.
                </p>
              )}
            </aside>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div className="footer-brand">
            <Logo light />
            <p>{event.tagline || 'Good food and cold drinks.'}</p>
          </div>
          <div className="footer-meta">
            <span>{formatDate(event.date, 'short')}</span>
            <span>{place}</span>
          </div>
          <div className="footer-links">
            <a href="#find-pass">My pass</a>
            <Link to="/room">3D room</Link>
            <Link to="/terrace">3D terrace</Link>
            <Link to="/gaming">Gaming slots</Link>
            <Link to="/order">Order</Link>
            <Link to="/songs">Songs</Link>
            <Link to="/feedback">Feedback</Link>
            <Link to="/admin">Staff login</Link>
          </div>
        </div>
        <div className="container footer-bottom">
          <span>Made with smoke and good food.</span>
          <span>One pass per guest · No pass, no entry</span>
        </div>
      </footer>
    </div>
  );
}
