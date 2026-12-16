import { useCallback, useEffect, useState } from 'react';
import { Gamepad2, RefreshCw, Trash2 } from 'lucide-react';
import { api } from '../lib/api.js';
import { useToast } from '../components/Toast.jsx';

function formatHour(hour) {
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h} ${suffix}`;
}

export default function GamingSlotsPage() {
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [busyId, setBusyId] = useState('');
  const { notify } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api('/api/gaming');
      setSlots(data.slots || []);
    } catch (err) {
      setError(err.message || 'Could not load gaming slots.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'Gaming slots · Entry desk';
    load();
  }, [load]);

  function handleSecretClick(e) {
    if (e.detail >= 3) {
      setUnlocked((prev) => !prev);
    }
  }

  async function handleRevoke(bookingId, slotLabel) {
    setBusyId(bookingId);
    try {
      const data = await api(`/api/admin/gaming/${encodeURIComponent(bookingId)}`, { method: 'DELETE' });
      setSlots(data.slots || []);
      notify(`Freed ${slotLabel} slot.`, 'info');
    } catch (err) {
      notify(err.message || 'Could not free slot.', 'error');
    } finally {
      setBusyId('');
    }
  }

  const bookedCount = slots.filter((s) => !s.available).length;
  const freeCount = slots.length - bookedCount;

  if (loading && slots.length === 0) {
    return (
      <div className="admin-page">
        <div className="admin-loading">
          <span className="spinner" aria-label="Loading gaming slots" />
        </div>
      </div>
    );
  }

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <p className="eyebrow">Gaming PC · 10 AM to 5 PM</p>
          <h1 onClick={handleSecretClick} style={{ userSelect: 'none' }}>
            Gaming slots.
          </h1>
          <p className="admin-page-sub">
            Timeline of who has booked each one-hour slot on the gaming PC.
          </p>
        </div>
        <div className="admin-head-actions">
          <button type="button" className="btn btn-outline" onClick={load} disabled={loading}>
            <RefreshCw size={16} aria-hidden="true" />
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </header>

      {error ? (
        <div className="admin-error-card">
          <h2>Could not load gaming slots.</h2>
          <p>{error}</p>
          <button type="button" className="btn btn-primary" onClick={load}>
            Try again
          </button>
        </div>
      ) : (
        <section className="admin-card gantt-card">
          <div className="gantt-summary">
            <span>
              <Gamepad2 size={17} aria-hidden="true" />
              <strong>{bookedCount}</strong> booked · <strong>{freeCount}</strong> free
            </span>
          </div>

          <div className="gantt-scroll">
            <div className="gantt-timeline">
              <div className="gantt-axis">
                {slots.map((s) => {
                  const hour = Number(String(s.slot).slice(0, 2));
                  return (
                    <div className="gantt-tick" key={s.slot}>
                      <span>{formatHour(hour)}</span>
                    </div>
                  );
                })}
              </div>

              <div className="gantt-track">
                {slots.map((s) => {
                  const hour = Number(String(s.slot).slice(0, 2));
                  const label = `${formatHour(hour)} – ${formatHour(hour + 1)}`;
                  const booked = !s.available && s.booking;
                  return (
                    <div
                      key={s.slot}
                      className={`gantt-block ${booked ? 'is-booked' : 'is-free'}`}
                      title={booked ? `${label}: ${s.booking.name} (${s.booking.game})` : `${label}: Free`}
                    >
                      <span className="gantt-time">{label}</span>
                      {booked ? (
                        <>
                          <strong className="gantt-guest">{s.booking.name}</strong>
                          <span className="gantt-game">{s.booking.game}</span>
                        </>
                      ) : (
                        <span className="gantt-empty">Available</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {unlocked && bookedCount > 0 ? (
            <div className="gantt-revoke-panel">
              <h3>Manage bookings</h3>
              <ul className="split-list">
                {slots
                  .filter((s) => !s.available && s.booking)
                  .map((s) => (
                    <li className="split-row" key={s.booking.id}>
                      <div>
                        <strong>
                          {s.slot} — {s.booking.name}
                        </strong>
                        <small>{s.booking.game}</small>
                      </div>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={busyId === s.booking.id}
                        onClick={() => handleRevoke(s.booking.id, s.slot)}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                        Revoke
                      </button>
                    </li>
                  ))}
              </ul>
            </div>
          ) : null}
        </section>
      )}
    </div>
  );
}
