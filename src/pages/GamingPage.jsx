import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Car,
  Check,
  Clock,
  Crosshair,
  Flame,
  Gamepad2,
  KeyRound,
  MapPin,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Swords,
  Trash2,
  X,
} from 'lucide-react';
import SiteHeader from '../components/SiteHeader.jsx';
import SiteFooter from '../components/SiteFooter.jsx';
import { useToast } from '../components/Toast.jsx';
import { useAuth } from '../auth.jsx';
import { api, eventLocationLabel, formatDate } from '../lib/api.js';
import fcPoster from '../assets/games/ea-fc-26.jpg';
import valorantPoster from '../assets/games/valorant.jpg';

const PASS_KEY = 'bbq_pass_code';

const BUNDLED_GAME_THUMBS = {
  'ea-fc-26': fcPoster,
  valorant: valorantPoster,
};

function hourLabel(hour) {
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h}:00 ${suffix}`;
}

function slotLabel(slot) {
  const text = String(slot || '');
  if (!/^\d{2}:00$/.test(text)) return '';
  const hour = Number(text.slice(0, 2));
  if (hour < 0 || hour > 23) return '';
  return `${hourLabel(hour)} – ${hourLabel(hour + 1)}`;
}

function GameArt({ game, className = 'game-card-img' }) {
  const src = game.imageUrl || BUNDLED_GAME_THUMBS[game.id] || '';
  if (src) return <img className={className} src={src} alt="" loading="lazy" />;
  const Icon = game.icon || Gamepad2;
  return (
    <span className="game-card-art" aria-hidden="true">
      <Icon size={48} strokeWidth={1.6} />
    </span>
  );
}

function PassBox({ verifiedGuest, passCode, setPassCode, passError, setPassError, verifying, verifyPass, useAnotherPass }) {
  return (
    <section className="gaming-block gaming-pass" aria-labelledby="pass-title">
      <h2 id="pass-title">
        <span className="gaming-step">1</span>
        Check your guest pass
      </h2>

      {verifiedGuest ? (
        <div className="gaming-verified">
          <span className="gaming-verified-icon">
            <ShieldCheck size={22} aria-hidden="true" />
          </span>
          <div>
            <small>Booking as</small>
            <strong>{verifiedGuest.name}</strong>
          </div>
          <button type="button" className="gaming-text-btn" onClick={useAnotherPass}>
            Use another pass
          </button>
        </div>
      ) : (
        <form
          className="gaming-pass-form"
          onSubmit={(event) => {
            event.preventDefault();
            verifyPass(passCode, false);
          }}
          noValidate
        >
          <label htmlFor="gaming-pass-code">Pass code</label>
          <div className="gaming-pass-row">
            <input
              id="gaming-pass-code"
              type="text"
              value={passCode}
              onChange={(event) => {
                setPassCode(event.target.value);
                if (passError) setPassError('');
              }}
              placeholder="Paste your pass code"
              autoComplete="off"
              spellCheck="false"
            />
            <button type="submit" className="btn btn-dark btn-sm" disabled={verifying}>
              <KeyRound size={15} aria-hidden="true" />
              {verifying ? 'Checking…' : 'Check'}
            </button>
          </div>
          <small className="gaming-pass-help">
            Enter the pass token from your pass link (or paste the full /pass/… link), not the BBQ-001 pass ID.
          </small>
        </form>
      )}

      {passError ? (
        <p className="field-error form-alert" role="alert">
          {passError}
        </p>
      ) : null}
    </section>
  );
}

function slotStatus(slot, eventDate) {
  const hour = Number(String(slot || '').slice(0, 2));
  if (!eventDate || !Number.isFinite(hour)) return 'upcoming';
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (eventDate > todayStr) return 'upcoming';
  if (eventDate < todayStr) return 'completed';
  const currentHour = now.getHours();
  if (currentHour >= hour + 1) return 'completed';
  if (currentHour === hour) return 'live';
  return 'upcoming';
}

function GamesScreen({ games, loadingGames, gaming, loadingGaming, gamingError, onRefresh, myBookings, eventDate, verifiedGuest, onCancelBooking, cancellingId, booting }) {
  const navigate = useNavigate();
  const freeCount = gaming ? gaming.slots.filter((item) => item.available).length : null;

  return (
    <>
      <div className="gaming-head">
        <p className="eyebrow">Gaming PC · One-hour slots</p>
        <h1>
          Pick a <em>game.</em>
        </h1>
        <p>
          Choose the game you want to play. Then pick a one-hour slot from 10 AM to 5 PM and confirm with your guest
          pass. Only guests with a valid pass can book.
        </p>
      </div>

      {booting ? (
        <div className="admin-loading" aria-busy="true">
          <span className="spinner" aria-label="Loading gaming slots" />
        </div>
      ) : (
        <>
      {verifiedGuest && myBookings.length > 0 ? (
        <section className="ticket-stubs-bar" aria-label="Your booked slots">
          <div className="ticket-stubs-head">
            <span className="ticket-stubs-eyebrow">Your booked slots</span>
            <span className="ticket-stubs-guest">{verifiedGuest.name}</span>
          </div>
          <div className="ticket-stubs-row">
            {myBookings.map((b) => {
              const status = slotStatus(b.slot, eventDate);
              return (
                <article className={`mini-ticket is-${status}`} key={b.id}>
                  <div className="mini-ticket-stub">
                    <span>{slotLabel(b.slot).replace(':00 ', '').replace(' – ', '–').replace(':00 ', '')}</span>
                  </div>
                  <div className="mini-ticket-perf" aria-hidden="true" />
                  <div className="mini-ticket-body">
                    <strong className="mini-ticket-game">{b.game}</strong>
                    <span className="mini-ticket-status">
                      {status === 'completed' ? 'Done' : status === 'live' ? 'Live now' : 'Upcoming'}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="mini-ticket-cancel"
                    disabled={cancellingId === b.id}
                    onClick={() => onCancelBooking(b)}
                    title="Cancel this booking"
                    aria-label={`Cancel the ${slotLabel(b.slot)} booking`}
                  >
                    {cancellingId === b.id ? (
                      <span className="spinner" aria-hidden="true" />
                    ) : (
                      <Trash2 size={15} aria-hidden="true" />
                    )}
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      {gamingError ? (
        <p className="field-error form-alert" role="alert">
          {gamingError}
        </p>
      ) : null}

      <div className="gaming-list-head">
        <h2>Games available</h2>
        {freeCount === null ? null : (
          <span className={`gaming-free-pill ${freeCount === 0 ? 'is-full' : ''}`}>
            {freeCount === 0 ? 'All slots booked' : `${freeCount} ${freeCount === 1 ? 'slot' : 'slots'} free`}
          </span>
        )}
        <button
          type="button"
          className="gaming-refresh"
          onClick={onRefresh}
          disabled={loadingGaming}
          title="Refresh the slots"
        >
          <RefreshCw size={15} aria-hidden="true" />
          {loadingGaming ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      {(loadingGames && games.length === 0) || (!gaming && loadingGaming) ? (
        <div className="admin-loading" aria-busy="true">
          <span className="spinner" aria-label="Loading games" />
        </div>
      ) : (
        <div className="game-grid game-grid-lg" role="group" aria-label="Games">
          {games.map((game) => (
              <button
                key={game.id}
                type="button"
                className="game-card"
                style={{ '--game-bg': game.bg }}
                onClick={() => navigate(`/gaming/${game.id}`)}
              >
                <GameArt game={game} />
                <span className="game-card-tag">{game.tag}</span>
                <span className="game-card-title">{game.title}</span>
                <span className="game-card-go" aria-hidden="true">
                  <ArrowRight size={16} />
                </span>
              </button>
            ))}
        </div>
      )}
        </>
      )}
    </>
  );
}

function SlotsScreen({ game, gaming, loadingGaming, gamingError, onRefresh, admin, freeingId, onFree }) {
  const navigate = useNavigate();

  return (
    <>
      <Link className="gaming-back" to="/gaming">
        <ArrowLeft size={16} aria-hidden="true" />
        All games
      </Link>

      <div className="gaming-pick-head">
        <span className="gaming-pick-poster" style={{ '--game-bg': game.bg }}>
          <GameArt game={game} className="gaming-pick-img" />
        </span>
        <div>
          <p className="eyebrow">{game.tag}</p>
          <h1>{game.title}</h1>
          <p className="gaming-pick-meta">Pick a one-hour slot. A grey slot is already booked.</p>
        </div>
      </div>

      <section className="gaming-block" aria-labelledby="slots-title">
        <div className="gaming-block-head">
          <h2 id="slots-title">Pick a time</h2>
          <button
            type="button"
            className="gaming-refresh"
            onClick={onRefresh}
            disabled={loadingGaming}
            title="Refresh the slots"
          >
            <RefreshCw size={15} aria-hidden="true" />
            {loadingGaming ? 'Loading…' : 'Refresh'}
          </button>
        </div>

        {gamingError ? (
          <p className="field-error form-alert" role="alert">
            {gamingError}
          </p>
        ) : null}

        <div className="slot-picker slot-picker-lg">
          {!gaming && loadingGaming ? (
            <span className="spinner" aria-label="Loading slots" />
          ) : null}
          {gaming?.slots?.map((item) => {
            const taken = !item.available;
            return (
              <div key={item.slot} className={`slot-card ${taken ? 'is-taken' : ''}`}>
                <button
                  type="button"
                  className="slot-card-main"
                  disabled={taken}
                  onClick={() => navigate(`/gaming/${game.id}/${item.slot}`)}
                >
                  <strong>{slotLabel(item.slot)}</strong>
                  {taken ? <span className="slot-taken">Booked</span> : <span className="slot-free">Free · Tap to pick</span>}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}

function SummaryScreen({
  game,
  slot,
  event,
  gaming,
  customGame,
  setCustomGame,
  verifiedGuest,
  passCode,
  setPassCode,
  passError,
  setPassError,
  verifying,
  verifyPass,
  useAnotherPass,
  formError,
  setFormError,
  busy,
  onConfirm,
}) {
  const navigate = useNavigate();
  const slotInfo = gaming?.slots?.find((item) => item.slot === slot) || null;
  const slotGone = Boolean(slotInfo && !slotInfo.available);
  const label = slotLabel(slot);
  const gameTitle = game.id === 'other' ? customGame.trim() : game.title;
  const eventDate = event ? formatDate(event.date) : 'Loading…';
  const venue = event ? eventLocationLabel(event) : 'Loading…';

  if (!label) {
    return (
      <div className="gaming-checkout">
        <Link className="gaming-back" to={`/gaming/${game.id}`}>
          <ArrowLeft size={16} aria-hidden="true" />
          Pick a time
        </Link>
        <section className="gaming-block">
          <h2>This time slot is not valid.</h2>
          <p className="gaming-note">Pick a time between 10 AM and 5 PM.</p>
          <button type="button" className="btn btn-dark" onClick={() => navigate(`/gaming/${game.id}`)}>
            Pick another time
          </button>
        </section>
      </div>
    );
  }

  return (
    <div className="gaming-checkout">
      <Link className="gaming-back" to={`/gaming/${game.id}`}>
        <ArrowLeft size={16} aria-hidden="true" />
        Change time
      </Link>

      <div className="gaming-head gaming-head-tight">
        <p className="eyebrow">Last step</p>
        <h1>
          Check your <em>booking.</em>
        </h1>
        <p>Check your pass, look over the details, then confirm your slot.</p>
      </div>

      {slotGone ? (
        <div className="gaming-warn" role="alert">
          <div>
            <strong>This slot was just booked by someone else.</strong>
            <p>Pick another free time.</p>
          </div>
          <button type="button" className="btn btn-dark btn-sm" onClick={() => navigate(`/gaming/${game.id}`)}>
            Pick another time
          </button>
        </div>
      ) : null}

      <div className="gaming-ticket">
        <span className="gaming-pick-poster" style={{ '--game-bg': game.bg }}>
          <GameArt game={game} className="gaming-pick-img" />
        </span>
        <div>
          <small>{game.tag}</small>
          <strong>{gameTitle || game.title}</strong>
          <p>
            {eventDate} · {label}
          </p>
        </div>
      </div>

      <PassBox
        verifiedGuest={verifiedGuest}
        passCode={passCode}
        setPassCode={setPassCode}
        passError={passError}
        setPassError={setPassError}
        verifying={verifying}
        verifyPass={verifyPass}
        useAnotherPass={useAnotherPass}
      />

      <section className="gaming-block gaming-summary" aria-labelledby="summary-title">
        <h2 id="summary-title">
          <span className="gaming-step">2</span>
          Booking summary
        </h2>
        <dl className="gaming-summary-list">
          <div>
            <dt>
              <Gamepad2 size={15} aria-hidden="true" /> Game
            </dt>
            <dd>{gameTitle || 'Not typed yet'}</dd>
          </div>
          <div>
            <dt>
              <CalendarDays size={15} aria-hidden="true" /> Date
            </dt>
            <dd>{eventDate}</dd>
          </div>
          <div>
            <dt>
              <Clock size={15} aria-hidden="true" /> Time
            </dt>
            <dd>{label}</dd>
          </div>
          <div>
            <dt>
              <MapPin size={15} aria-hidden="true" /> Venue
            </dt>
            <dd>{venue}</dd>
          </div>
          <div>
            <dt>
              <ShieldCheck size={15} aria-hidden="true" /> Guest
            </dt>
            <dd>{verifiedGuest ? verifiedGuest.name : 'Pass not checked yet'}</dd>
          </div>
        </dl>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            onConfirm();
          }}
          noValidate
        >
          {formError ? (
            <p className="field-error form-alert" role="alert">
              {formError}
            </p>
          ) : null}
          <button
            type="submit"
            className="btn btn-primary gaming-submit"
            disabled={busy || slotGone || (!gaming && !event)}
          >
            <Check size={18} aria-hidden="true" />
            {busy ? 'Booking…' : 'Confirm booking'}
          </button>
        </form>
      </section>
    </div>
  );
}

function ConfirmedScreen({ event, booking, gameTitle }) {
  const state = useLocation().state || {};
  const booked = booking || state.booking;
  const bookedGame = gameTitle || state.game;
  const navigate = useNavigate();

  if (!booked) {
    return (
      <div className="gaming-checkout">
        <section className="gaming-block gaming-confirm-card">
          <h1>No booking to show.</h1>
          <p className="gaming-note">Pick a game and a time to book a slot.</p>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/gaming')}>
            <Gamepad2 size={17} aria-hidden="true" />
            Book a slot
          </button>
        </section>
      </div>
    );
  }

  const label = slotLabel(booked.slot);
  const eventDate = event ? formatDate(event.date) : '';
  const venue = event ? eventLocationLabel(event) : '';
  const bookingId = String(booked.id || '').slice(0, 8).toUpperCase();

  return (
    <div className="gaming-checkout">
      <section className="gaming-block gaming-confirm-card" aria-labelledby="confirm-title">
        <span className="gaming-confirm-icon">
          <Check size={38} strokeWidth={2.6} aria-hidden="true" />
        </span>
        <p className="eyebrow">Booking confirmed</p>
        <h1 id="confirm-title">
          Your slot is <em>confirmed!</em>
        </h1>
        <p className="gaming-confirm-lead">
          See you at the gaming PC, {booked.name || 'guest'}. Show your pass at the gate.
        </p>

        <dl className="gaming-summary-list gaming-confirm-list">
          {bookingId ? (
            <div>
              <dt>Booking ID</dt>
              <dd>{bookingId}</dd>
            </div>
          ) : null}
          <div>
            <dt>
              <Gamepad2 size={15} aria-hidden="true" /> Game
            </dt>
            <dd>{bookedGame || booked.game}</dd>
          </div>
          {eventDate ? (
            <div>
              <dt>
                <CalendarDays size={15} aria-hidden="true" /> Date
              </dt>
              <dd>{eventDate}</dd>
            </div>
          ) : null}
          <div>
            <dt>
              <Clock size={15} aria-hidden="true" /> Time
            </dt>
            <dd>{label}</dd>
          </div>
          {venue ? (
            <div>
              <dt>
                <MapPin size={15} aria-hidden="true" /> Venue
              </dt>
              <dd>{venue}</dd>
            </div>
          ) : null}
          <div>
            <dt>
              <ShieldCheck size={15} aria-hidden="true" /> Guest
            </dt>
            <dd>{booked.name}</dd>
          </div>
        </dl>

        <div className="gaming-actions">
          <Link className="btn btn-primary" to="/gaming">
            <Gamepad2 size={17} aria-hidden="true" />
            Book another slot
          </Link>
          <Link className="btn btn-outline" to="/">
            Back to home
          </Link>
        </div>
      </section>
    </div>
  );
}

export default function GamingPage() {
  const { admin } = useAuth();
  const { notify } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [games, setGames] = useState([]);
  const [loadingGames, setLoadingGames] = useState(true);
  const [myBookings, setMyBookings] = useState([]);
  const [gaming, setGaming] = useState(null);
  const [loadingGaming, setLoadingGaming] = useState(true);
  const [gamingError, setGamingError] = useState('');
  const [checkingSavedPass, setCheckingSavedPass] = useState(() => {
    try {
      return Boolean(window.localStorage.getItem(PASS_KEY));
    } catch {
      return false;
    }
  });
  const [bookingsSettled, setBookingsSettled] = useState(false);
  const [booted, setBooted] = useState(false);
  const [event, setEvent] = useState(null);

  const [customGame, setCustomGame] = useState('');
  const [passCode, setPassCode] = useState('');
  const [verifiedGuest, setVerifiedGuest] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [passError, setPassError] = useState('');

  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [freeingId, setFreeingId] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);

  const cleanPath = location.pathname.replace(/\/+$/, '');
  const parts = cleanPath.split('/').filter(Boolean);
  let screen = 'games';
  if (parts[1] === 'confirmed') screen = 'confirmed';
  else if (parts.length >= 3) screen = 'summary';
  else if (parts[1]) screen = 'slots';

  const game = games.find((item) => item.id === parts[1]) || null;
  const slot = parts[2] || '';
  const knownScreen = parts.length <= 3 && (screen !== 'slots' && screen !== 'summary' ? true : Boolean(game));
  const confirmation = screen === 'confirmed' ? location.state || {} : {};

  useEffect(() => {
    if (screen === 'games') document.title = 'Gaming slots · Smoke & Sizzle BBQ';
    else if (screen === 'slots' && game) document.title = `${game.title} · Pick a time · Smoke & Sizzle BBQ`;
    else if (screen === 'summary' && game) document.title = `Confirm your slot · ${game.title} · Smoke & Sizzle BBQ`;
    else if (screen === 'confirmed') document.title = 'Slot confirmed · Smoke & Sizzle BBQ';
  }, [screen, game]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  const loadGaming = useCallback(async (silent = false) => {
    if (!silent) setLoadingGaming(true);
    try {
      const data = await api('/api/gaming');
      setGaming(data);
      setGamingError('');
    } catch (err) {
      if (!silent) setGamingError(err.message || 'Could not load the gaming slots.');
    } finally {
      if (!silent) setLoadingGaming(false);
    }
  }, []);

  const verifyPass = useCallback(async (rawCode, silent = false) => {
    const code = String(rawCode || '').trim();
    if (!code) {
      setPassError('Enter the pass code from your pass.');
      return null;
    }
    setVerifying(true);
    setPassError('');
    try {
      const data = await api('/api/gaming/verify', { method: 'POST', body: { code } });
      // Save only the pass code, even when the guest pasted a full pass link.
      const savedCode = data.passCode || code;
      setVerifiedGuest(data.guest);
      setPassCode(savedCode);
      try {
        window.localStorage.setItem(PASS_KEY, savedCode);
      } catch {
        // Storage can be blocked. The code still works for this visit.
      }
      return data.guest;
    } catch (err) {
      setVerifiedGuest(null);
      setPassError(err.message || 'Could not check this pass.');
      if (silent) {
        setPassCode('');
        try {
          window.localStorage.removeItem(PASS_KEY);
        } catch {
          // Ignore.
        }
      }
      return null;
    } finally {
      setVerifying(false);
    }
  }, []);

  useEffect(() => {
    loadGaming();
    setLoadingGames(true);
    api('/api/games')
      .then((data) => {
        if (Array.isArray(data.games)) setGames(data.games);
      })
      .catch(() => {})
      .finally(() => setLoadingGames(false));
    api('/api/event')
      .then((data) => setEvent(data.event))
      .catch(() => {
        // Date and venue stay as loading text. Booking still works.
      });
    let saved = '';
    try {
      saved = window.localStorage.getItem(PASS_KEY) || '';
    } catch {
      saved = '';
    }
    if (saved) {
      setPassCode(saved);
      verifyPass(saved, true).finally(() => setCheckingSavedPass(false));
    } else {
      setCheckingSavedPass(false);
    }
  }, [loadGaming, verifyPass]);

  // Keep the slots fresh while people book: refresh on focus and every 15 s.
  useEffect(() => {
    if (checkingSavedPass) return;
    if (!verifiedGuest || !passCode) {
      setMyBookings([]);
      setBookingsSettled(true);
      return;
    }
    api('/api/gaming/my-bookings', { method: 'POST', body: { code: passCode } })
      .then((data) => setMyBookings(data.bookings || []))
      .catch(() => setMyBookings([]))
      .finally(() => setBookingsSettled(true));
  }, [verifiedGuest, passCode, gaming, checkingSavedPass]);

  // Show the booked slots, free slot count, and game list together once all initial loads settle.
  useEffect(() => {
    if (!loadingGames && !loadingGaming && !checkingSavedPass && bookingsSettled) setBooted(true);
  }, [loadingGames, loadingGaming, checkingSavedPass, bookingsSettled]);

  useEffect(() => {
    const onFocus = () => loadGaming(true);
    window.addEventListener('focus', onFocus);
    const timer = window.setInterval(() => loadGaming(true), 15000);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.clearInterval(timer);
    };
  }, [loadGaming]);

  function useAnotherPass() {
    setVerifiedGuest(null);
    setPassCode('');
    setPassError('');
    try {
      window.localStorage.removeItem(PASS_KEY);
    } catch {
      // Ignore.
    }
  }

  async function handleCancelBooking(booking) {
    if (!booking || !passCode) return false;
    setCancellingId(booking.id);
    try {
      const data = await api(`/api/gaming/bookings/${encodeURIComponent(booking.id)}`, {
        method: 'DELETE',
        body: { code: passCode },
      });
      if (Array.isArray(data?.slots)) setGaming({ slots: data.slots });
      setMyBookings((prev) => prev.filter((item) => item.id !== booking.id));
      notify(`Cancelled the ${slotLabel(booking.slot)} slot. It is free again.`, 'success');
      return true;
    } catch (err) {
      notify(err.message || 'Could not cancel this booking.', 'error');
      loadGaming(true);
      return false;
    } finally {
      setCancellingId(null);
    }
  }

  async function handleFree(booking) {
    if (!booking) return;
    setFreeingId(booking.id);
    try {
      const data = await api(`/api/admin/gaming/${encodeURIComponent(booking.id)}`, { method: 'DELETE' });
      setGaming(data);
      notify(`Freed the ${slotLabel(booking.slot)} slot.`, 'success');
    } catch (err) {
      notify(err.message || 'Could not free this slot.', 'error');
    } finally {
      setFreeingId(null);
    }
  }

  async function handleConfirm() {
    if (!game) return;
    if (!verifiedGuest) {
      setFormError('');
      setPassError('Check your guest pass first. Then confirm your booking.');
      return;
    }
    const gameTitle = game.title;
    if (!gameTitle) {
      setFormError('Type the name of the game.');
      return;
    }
    if (!slotLabel(slot)) {
      setFormError('Pick a valid time slot.');
      return;
    }

    setBusy(true);
    setFormError('');
    const label = slotLabel(slot);
    try {
      const data = await api('/api/gaming/bookings', {
        method: 'POST',
        body: { slot, game: gameTitle, code: passCode },
      });
      setGaming(data);
      notify(`Slot booked: ${label}. See you there.`, 'success');
      setCustomGame('');
      navigate('/gaming/confirmed', { state: { booking: data.booking, game: gameTitle } });
    } catch (err) {
      if (Array.isArray(err.data?.slots)) setGaming({ slots: err.data.slots });
      if (err.status === 409) {
        setFormError(err.message || 'That slot was just booked by someone else. Pick another time.');
      } else if (err.status === 403 || err.status === 404) {
        setVerifiedGuest(null);
        setPassError(err.message || 'This pass cannot book a slot.');
        setFormError('Check your guest pass again, then confirm.');
      } else {
        setFormError(err.message || 'Could not book this slot.');
      }
    } finally {
      setBusy(false);
    }
  }

  let body;
  if (!knownScreen) {
    body = (
      <div className="gaming-checkout">
        <section className="gaming-block gaming-confirm-card">
          <p className="eyebrow">404 · Not found</p>
          <h1>This game was not found.</h1>
          <Link className="btn btn-primary" to="/gaming">
            See all games
          </Link>
        </section>
      </div>
    );
  } else if (screen === 'games') {
    body = (
      <GamesScreen
        games={games}
        loadingGames={loadingGames}
        gaming={gaming}
        loadingGaming={loadingGaming}
        gamingError={gamingError}
        onRefresh={() => loadGaming()}
        myBookings={myBookings}
        eventDate={event?.date}
        verifiedGuest={verifiedGuest}
        onCancelBooking={handleCancelBooking}
        cancellingId={cancellingId}
        booting={!booted}
      />
    );
  } else if (screen === 'slots') {
    body = (
      <SlotsScreen
        game={game}
        gaming={gaming}
        loadingGaming={loadingGaming}
        gamingError={gamingError}
        onRefresh={() => loadGaming()}
        admin={admin}
        freeingId={freeingId}
        onFree={handleFree}
      />
    );
  } else if (screen === 'summary') {
    body = (
      <SummaryScreen
        game={game}
        slot={slot}
        event={event}
        gaming={gaming}
        customGame={customGame}
        setCustomGame={setCustomGame}
        verifiedGuest={verifiedGuest}
        passCode={passCode}
        setPassCode={setPassCode}
        passError={passError}
        setPassError={setPassError}
        verifying={verifying}
        verifyPass={verifyPass}
        useAnotherPass={useAnotherPass}
        formError={formError}
        setFormError={setFormError}
        busy={busy}
        onConfirm={handleConfirm}
      />
    );
  } else {
    body = <ConfirmedScreen event={event} booking={confirmation.booking} gameTitle={confirmation.game} />;
  }

  return (
    <div className="home gaming-page">
      <SiteHeader />
      <main className="gaming-main container">{body}</main>
      <SiteFooter />
    </div>
  );
}
