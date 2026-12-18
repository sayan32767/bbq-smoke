import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarPlus,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Gamepad2,
  LockKeyhole,
  MapPin,
  Navigation,
  Printer,
  ShieldCheck,
  Shirt,
  Ticket,
} from 'lucide-react';
import Logo from '../components/Logo.jsx';
import { useToast } from '../components/Toast.jsx';
import {
  api,
  ApiError,
  copyText,
  extractPassCode,
  eventLocationLabel,
  formatDate,
  formatDateTime,
  formatTimeRange,
  googleCalendarUrl,
  mapLinkFor,
} from '../lib/api.js';
import chickenImage from '../assets/bbq-chicken.webp';
import posterImage from '../assets/bbq-poster.webp';

function removeSavedPass(token) {
  try {
    if (token && window.localStorage.getItem('bbq_pass_code') === token) {
      window.localStorage.removeItem('bbq_pass_code');
      window.dispatchEvent(new Event('bbq-pass-changed'));
    }
  } catch {
    // Storage may be blocked in private mode.
  }
}

export default function PassPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [codeError, setCodeError] = useState('');
  const [checkingCode, setCheckingCode] = useState(false);
  const { notify } = useToast();

  useEffect(() => {
    if (!token) return undefined;
    let active = true;
    setLoading(true);
    setError(null);
    setData(null);
    api(`/api/pass/${encodeURIComponent(token)}`)
      .then((result) => {
        if (active) {
          setData(result);
          // Remember this pass on this device so the gaming page can use it.
          try {
            if (result?.guest?.token) {
              window.localStorage.setItem('bbq_pass_code', result.guest.token);
              window.dispatchEvent(new Event('bbq-pass-changed'));
            }
          } catch {
            // Storage may be blocked in private mode. The guest can paste the code.
          }
        }
      })
      .catch((err) => {
        if (active) {
          const status = err instanceof ApiError ? err.status : 0;
          if (status === 404 || status === 410) removeSavedPass(token);
          setError({
            status,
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
    if (!token) document.title = 'My pass · Smoke & Sizzle';
    else if (data?.event?.eventName) document.title = `Your pass · ${data.event.eventName}`;
    else document.title = 'Your pass · Smoke & Sizzle';
  }, [data, token]);

  async function handlePassLookup(e) {
    e.preventDefault();
    const code = extractPassCode(codeInput);
    if (!code) {
      setCodeError('Enter the pass code printed on your pass.');
      return;
    }
    setCodeError('');
    setCheckingCode(true);
    try {
      await api('/api/pass/name', { method: 'POST', body: { code } });
      navigate(`/pass/${encodeURIComponent(code)}`);
    } catch (err) {
      setCodeError(err?.message || 'This pass could not be found. Check the code and try again.');
    } finally {
      setCheckingCode(false);
    }
  }

  if (!token) {
    return (
      <div className="pass-error-page pass-entry-page">
        <div className="pass-error-top">
          <Logo />
        </div>
        <div className="pass-error-card pass-entry-card">
          <span className="pass-error-icon">
            <Ticket size={30} aria-hidden="true" />
          </span>
          <p className="eyebrow">My pass</p>
          <h1>Enter your pass code</h1>
          <p>Paste the pass code printed under the QR on your pass. You can also paste the full pass link.</p>
          <form className="pass-entry-form" onSubmit={handlePassLookup} noValidate>
            <label className="sr-only" htmlFor="pass-entry-code">
              Pass code
            </label>
            <input
              id="pass-entry-code"
              type="text"
              value={codeInput}
              onChange={(e) => {
                setCodeInput(e.target.value);
                if (codeError) setCodeError('');
              }}
              placeholder="Paste your code here"
              autoComplete="off"
              spellCheck="false"
              aria-invalid={Boolean(codeError)}
              aria-describedby={codeError ? 'pass-entry-error' : undefined}
            />
            <button type="submit" className="btn btn-primary" disabled={checkingCode}>
              {checkingCode ? 'Checking…' : 'Open my pass'}
            </button>
          </form>
          {codeError ? (
            <p className="field-error" id="pass-entry-error" role="alert">
              {codeError}
            </p>
          ) : null}
          <Link to="/" className="text-link text-link-muted pass-entry-back">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to the event
          </Link>
        </div>
      </div>
    );
  }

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
          <Link to="/pass" className="btn btn-primary">
            <ArrowLeft size={18} aria-hidden="true" />
            Try another pass code
          </Link>
        </div>
      </div>
    );
  }

  const { guest, event, qrDataUrl, imageUrl, pdfUrl } = data;
  const passImageUrl = imageUrl || pdfUrl;
  const arrived = Boolean(guest.checkedInAt);
  const place = eventLocationLabel(event);
  const venue = event.venueName || 'Location to be announced';
  const calendarUrl = googleCalendarUrl(event, typeof window !== 'undefined' ? window.location.href : '');
  const mapUrl = mapLinkFor(event);
  const statusText = guest.checkedOutAt
    ? `Checked out on ${formatDateTime(guest.checkedOutAt)}`
    : arrived
      ? `Used on ${formatDateTime(guest.checkedInAt)}`
      : 'Not used yet';

  return (
    <div className="pass-page">
      <header className="pass-topbar">
        <div className="container pass-topbar-inner">
          <Logo />
          <Link to="/" className="text-link text-link-muted pass-back-link" aria-label="Back to the event">
            <ArrowLeft size={16} aria-hidden="true" />
            <span className="pass-back-label">Back to the event</span>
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
              <div className="pass-info-box">
                <span className="pass-label">Entry</span>
                <strong>Admit one guest · one entry</strong>
              </div>
              {guest.duties?.length > 0 ? (
                <div className="pass-info-box">
                  <span className="pass-label">Your duties</span>
                  <strong>{guest.duties.join(', ')}</strong>
                </div>
              ) : null}
              <div className="pass-info-box">
                <span className="pass-label">Status</span>
                <strong>{statusText}</strong>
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

        <section className="pass-summary" aria-labelledby="summary-title">
          <div className="pass-summary-head">
            <span className="pass-summary-icon">
              <Ticket size={20} aria-hidden="true" />
            </span>
            <div>
              <p className="eyebrow">Event summary</p>
              <h2 id="summary-title">Your booking details</h2>
            </div>
            <span className={`pass-status-pill ${arrived ? 'is-used' : ''}`}>{arrived ? 'Used' : 'Ready to use'}</span>
          </div>
          <dl className="pass-summary-grid">
            <div>
              <dt>
                <CalendarPlus size={15} aria-hidden="true" /> Date
              </dt>
              <dd>{formatDate(event.date, 'long')}</dd>
            </div>
            <div>
              <dt>
                <Clock size={15} aria-hidden="true" /> Time
              </dt>
              <dd>{formatTimeRange(event)}</dd>
            </div>
            <div className="pass-summary-wide">
              <dt>
                <MapPin size={15} aria-hidden="true" /> Venue
              </dt>
              <dd>
                {place}
                {mapUrl ? (
                  <a href={mapUrl} target="_blank" rel="noreferrer">
                    Get directions <ExternalLink size={14} aria-hidden="true" />
                  </a>
                ) : null}
              </dd>
            </div>
            <div>
              <dt>
                <Ticket size={15} aria-hidden="true" /> Pass
              </dt>
              <dd>
                {guest.id} · Admit one guest · One entry
              </dd>
            </div>
            <div>
              <dt>
                <Shirt size={15} aria-hidden="true" /> Dress code
              </dt>
              <dd>{event.dressCode || 'Come as you are.'}</dd>
            </div>
          </dl>
          <p className="pass-summary-note">{event.passNote || 'One pass per guest. One scan only. No pass, no entry.'}</p>
          <div className="pass-summary-actions">
            {calendarUrl ? (
              <a className="btn btn-primary" href={calendarUrl} target="_blank" rel="noreferrer">
                <CalendarPlus size={18} aria-hidden="true" />
                Add to calendar
              </a>
            ) : null}
            <a className="btn btn-outline" href="/api/event/calendar.ics">
              <Download size={18} aria-hidden="true" />
              Download calendar file
            </a>
            {mapUrl ? (
              <a className="btn btn-outline" href={mapUrl} target="_blank" rel="noreferrer">
                <Navigation size={18} aria-hidden="true" />
                Get directions
              </a>
            ) : null}
            <Link className="btn btn-outline" to="/gaming">
              <Gamepad2 size={18} aria-hidden="true" />
              Book a gaming slot
            </Link>
          </div>
        </section>

        <div className="pass-actions">
          <a className="btn btn-primary btn-lg" href={passImageUrl} download>
            <Download size={19} aria-hidden="true" />
            Download pass image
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
