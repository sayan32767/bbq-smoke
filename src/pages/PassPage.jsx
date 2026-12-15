import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  LockKeyhole,
  MapPin,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import Logo from '../components/Logo.jsx';
import { useToast } from '../components/Toast.jsx';
import { api, ApiError, copyText, formatDate, formatDateTime, formatTimeRange } from '../lib/api.js';
import chickenImage from '../assets/bbq-chicken.webp';
import posterImage from '../assets/bbq-poster.webp';

export default function PassPage() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const { notify } = useToast();

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setData(null);
    api(`/api/pass/${encodeURIComponent(token)}`)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err) => {
        if (active) {
          setError({
            status: err instanceof ApiError ? err.status : 0,
            message: err.message || 'This pass could not be loaded.',
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    if (data?.event?.eventName) document.title = `Your pass · ${data.event.eventName}`;
    else document.title = 'Your pass · Smoke & Sizzle';
  }, [data]);

  async function handleCopy() {
    try {
      await copyText(data?.guest?.token || '');
      setCopied(true);
      notify('Pass code copied.', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      notify('Could not copy automatically. Select the code and copy it.', 'error');
    }
  }

  if (loading) {
    return (
      <div className="page-loader">
        <Logo />
        <span className="spinner" aria-label="Loading pass" />
        <p className="page-loader-note">Loading your pass…</p>
      </div>
    );
  }

  if (error || !data) {
    const revoked = error?.status === 410;
    const missing = error?.status === 404;
    return (
      <div className="pass-error-page">
        <div className="pass-error-top">
          <Logo />
        </div>
        <div className="pass-error-card">
          <span className="pass-error-icon">
            <LockKeyhole size={30} aria-hidden="true" />
          </span>
          <p className="eyebrow">{revoked ? 'Pass revoked' : missing ? 'Pass not found' : 'Pass unavailable'}</p>
          <h1>
            {revoked
              ? 'This pass has been cancelled.'
              : missing
                ? 'We could not find that pass.'
                : 'This pass could not load.'}
          </h1>
          <p>
            {revoked
              ? 'The gate team cancelled this pass. If you think that is a mistake, contact the host.'
              : missing
                ? 'Check the pass code for typos. It is the long code printed under the QR on your pass.'
                : error?.message || 'Try again in a moment.'}
          </p>
          <Link to="/#find-pass" className="btn btn-primary">
            <ArrowLeft size={18} aria-hidden="true" />
            Try another pass code
          </Link>
        </div>
      </div>
    );
  }

  const { guest, event, qrDataUrl, pdfUrl } = data;
  const venue = event.venueName || 'Location to be announced';
  const arrived = Boolean(guest.checkedInAt);

  return (
    <div className="pass-page">
      <header className="pass-topbar">
        <div className="container pass-topbar-inner">
          <Logo />
          <Link to="/" className="text-link text-link-muted">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to the event
          </Link>
        </div>
      </header>

      <main className="container pass-wrap">
        <div className="pass-intro">
          <p className="eyebrow">Your guest pass</p>
          <h1>
            Show this at <em>the gate.</em>
          </h1>
          <p>
            Keep it on your phone or print it. Staff will scan the QR once when you arrive.
          </p>
        </div>

        <article className={`pass-ticket ${arrived ? 'pass-ticket-used' : ''}`} aria-label={`Guest pass for ${guest.name}`}>
          <div className="pass-main">
            <div className="pass-main-top">
              <span className="pass-pill">Guest pass</span>
              <span className="pass-id-top">{guest.id}</span>
            </div>

            <p className="pass-kicker">You are officially invited to</p>
            <h2 className="pass-event-name">{event.eventName}</h2>

            <div className="pass-name-block">
              <span className="pass-label">Admit</span>
              <strong className="pass-guest-name">{guest.name}</strong>
            </div>

            <div className="pass-info-grid">
              <div className="pass-info-box">
                <span className="pass-label">Date</span>
                <strong>{formatDate(event.date, 'short')}</strong>
              </div>
              <div className="pass-info-box">
                <span className="pass-label">Time</span>
                <strong>{formatTimeRange(event)}</strong>
              </div>
            </div>

            <div className="pass-venue">
              <MapPin size={17} aria-hidden="true" />
              <div>
                <strong>{venue}</strong>
                {event.address ? <span>{event.address}</span> : null}
              </div>
            </div>

            <p className="pass-rule">{event.passNote || 'One pass per guest. One scan only. No pass, no entry.'}</p>

            <div className="pass-mascots">
              <img src={chickenImage} alt="" aria-hidden="true" />
              <img src={posterImage} alt="" aria-hidden="true" />
              <span>One scan only.</span>
            </div>
          </div>

          <div className="pass-stub">
            <span className="pass-stub-label">Scan at the gate</span>
            <div className="pass-qr-frame">
              <img src={qrDataUrl} alt={`QR code pass for ${guest.name}`} width="240" height="240" />
              {arrived ? <span className="pass-used-stamp">Checked in</span> : null}
            </div>
            <strong className="pass-stub-id">{guest.id}</strong>
            <span className="pass-stub-note">One pass · one guest · one entry</span>
            {arrived ? (
              <span className="pass-arrived-note">Already scanned at {formatDateTime(guest.checkedInAt)}</span>
            ) : null}
          </div>
        </article>

        {arrived ? (
          <div className="pass-banner pass-banner-used" role="status">
            <Check size={18} aria-hidden="true" />
            <span>
              Already scanned on {formatDateTime(guest.checkedInAt)}. One entry per pass, so this pass will not open the gate
              again.
            </span>
          </div>
        ) : null}

        <div className="pass-actions">
          <a className="btn btn-primary btn-lg" href={pdfUrl} download>
            <Download size={19} aria-hidden="true" />
            Download PDF pass
          </a>
          <button type="button" className="btn btn-outline btn-lg" onClick={() => window.print()}>
            <Printer size={19} aria-hidden="true" />
            Print it
          </button>
          <button type="button" className="btn btn-outline btn-lg" onClick={handleCopy}>
            {copied ? <Check size={19} aria-hidden="true" /> : <Copy size={19} aria-hidden="true" />}
            {copied ? 'Copied!' : 'Copy pass code'}
          </button>
        </div>

        <div className="pass-code-box">
          <div>
            <span className="eyebrow">Your pass code</span>
            <p>Lost this page? Enter this code under “Unlock your pass” on the event page to bring your ticket back.</p>
          </div>
          <code>{guest.token}</code>
        </div>

        <div className="pass-lore" aria-label="From the album">
          <figure className="pass-lore-card">
            <div className="pass-lore-media">
              <img src={chickenImage} alt="A chicken with a human face and three chicks that also have human faces" />
            </div>
            <figcaption>
              <strong>The Manager.</strong>
              <span>One pass, one guest, one entry.</span>
            </figcaption>
          </figure>
          <figure className="pass-lore-card">
            <div className="pass-lore-media">
              <img src={posterImage} alt="Barbecue party poster showing the grill master’s face on a grill" />
            </div>
            <figcaption>
              <strong>Grill Master Special.</strong>
              <span>He is on the grill instead of chicken. Use the real date on your pass.</span>
            </figcaption>
          </figure>
        </div>

        <div className="pass-tips">
          <div className="pass-tip">
            <ShieldCheck size={20} aria-hidden="true" />
            <div>
              <strong>This pass is yours alone.</strong>
              <span>One QR, one guest, one entry. Do not share it. It only works once.</span>
            </div>
          </div>
          <div className="pass-tip">
            <Printer size={20} aria-hidden="true" />
            <div>
              <strong>Bring it your way.</strong>
              <span>A phone screen works. A printed copy works too.</span>
            </div>
          </div>
        </div>
      </main>

      <footer className="pass-footer">
        <div className="container">
          <span>{event.eventName}</span>
          <span>{formatDate(event.date, 'long')}</span>
          <span>No pass, no entry.</span>
        </div>
      </footer>
    </div>
  );
}
