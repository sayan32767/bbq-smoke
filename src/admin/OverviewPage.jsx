import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  MapPin,
  Plus,
  ScanLine,
  ShieldOff,
  Ticket,
  UserCheck,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { api, formatDate, formatDateTime, formatTimeRange } from '../lib/api.js';

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function initials(name) {
  return String(name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

function ActivityIcon({ entry }) {
  if (entry.outcome === 'admitted') return <CheckCircle2 size={17} aria-hidden="true" />;
  if (entry.outcome === 'denied') return <XCircle size={17} aria-hidden="true" />;
  if (entry.kind === 'guest') return <UserPlus size={17} aria-hidden="true" />;
  return <Ticket size={17} aria-hidden="true" />;
}

export default function OverviewPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await api('/api/admin/overview');
      setData(result);
    } catch (err) {
      setError(err.message || 'Could not load the overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'Overview · Entry desk';
    load();
  }, [load]);

  if (loading && !data) {
    return (
      <div className="admin-page">
        <div className="admin-loading">
          <span className="spinner" aria-label="Loading overview" />
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="admin-page">
        <div className="admin-error-card">
          <h2>Could not load the overview.</h2>
          <p>{error}</p>
          <button type="button" className="btn btn-primary" onClick={load}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  const { settings, stats, recentActivity, recentGuests } = data;
  const venue = settings.venueName || 'Location to be announced';

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <p className="eyebrow">Overview</p>
          <h1>{greeting()}.</h1>
          <p className="admin-page-sub">
            Here is the latest for <strong>{settings.eventName}</strong>. Who is inside, who is still waiting, and which passes have been revoked.
          </p>
        </div>
        <div className="admin-head-actions">
          <Link to="/admin/guests?add=1" className="btn btn-outline">
            <Plus size={18} aria-hidden="true" />
            Add guest
          </Link>
          <Link to="/admin/scanner" className="btn btn-primary">
            <ScanLine size={18} aria-hidden="true" />
            Scan a pass
          </Link>
        </div>
      </header>

      <section className="stat-grid" aria-label="Attendance summary">
        <article className="stat-card">
          <span className="stat-icon stat-icon-forest">
            <Users size={20} aria-hidden="true" />
          </span>
          <div>
            <span className="stat-label">Total passes</span>
            <strong className="stat-value">{stats.total}</strong>
            <small className="stat-note">{stats.active} active {stats.active === 1 ? 'pass' : 'passes'}</small>
          </div>
        </article>
        <article className="stat-card stat-card-good">
          <span className="stat-icon stat-icon-green">
            <UserCheck size={20} aria-hidden="true" />
          </span>
          <div>
            <span className="stat-label">Inside the gate</span>
            <strong className="stat-value">{stats.checkedIn}</strong>
            <small className="stat-note">Checked in so far</small>
          </div>
        </article>
        <article className="stat-card">
          <span className="stat-icon stat-icon-gold">
            <Clock size={20} aria-hidden="true" />
          </span>
          <div>
            <span className="stat-label">Still outside</span>
            <strong className="stat-value">{stats.waiting}</strong>
            <small className="stat-note">Active passes not scanned yet</small>
          </div>
        </article>
        <article className="stat-card">
          <span className="stat-icon stat-icon-red">
            <ShieldOff size={20} aria-hidden="true" />
          </span>
          <div>
            <span className="stat-label">Revoked passes</span>
            <strong className="stat-value">{stats.revoked}</strong>
            <small className="stat-note">These passes no longer work.</small>
          </div>
        </article>
      </section>

      <div className="overview-grid">
        <section className="panel attendance-panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">Attendance</p>
              <h2>Who has arrived?</h2>
            </div>
            <Link to="/admin/guests" className="text-link">
              Guest list <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>

          <div className="attendance-body">
            <div
              className="donut"
              style={{ '--progress': `${Math.min(100, Math.max(0, stats.attendanceRate)) * 3.6}deg` }}
              role="img"
              aria-label={`${stats.attendanceRate} percent of active guests checked in`}
            >
              <div className="donut-inner">
                <strong>{stats.attendanceRate}%</strong>
                <span>arrived</span>
              </div>
            </div>
            <div className="attendance-info">
              <h3>
                {stats.active === 0
                  ? 'No active passes yet.'
                  : stats.checkedIn === stats.active
                    ? 'Everyone with an active pass is inside.'
                    : `${stats.checkedIn} of ${stats.active} guests are inside.`}
              </h3>
              <p>
                {stats.active === 0
                  ? 'Add your first guest and their personal QR pass appears straight away.'
                  : stats.waiting > 0
                    ? `${stats.waiting} ${stats.waiting === 1 ? 'guest is' : 'guests are'} still waiting to arrive.`
                    : 'All active passes have been scanned.'}
              </p>
              <div className="progress-bar" aria-hidden="true">
                <span style={{ width: `${Math.min(100, stats.attendanceRate)}%` }} />
              </div>
              <div className="attendance-legend">
                <span>
                  <i className="legend-dot legend-green" /> Inside: <strong>{stats.checkedIn}</strong>
                </span>
                <span>
                  <i className="legend-dot legend-gold" /> Expected: <strong>{stats.waiting}</strong>
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="panel event-snapshot">
          <div className="panel-head">
            <div>
              <p className="eyebrow">The party</p>
              <h2>Date and place</h2>
            </div>
            <Link to="/admin/settings" className="text-link">
              Edit <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <div className="snapshot-list">
            <div className="snapshot-row">
              <span className="snapshot-icon">
                <CalendarDays size={18} aria-hidden="true" />
              </span>
              <div>
                <small>Date &amp; time</small>
                <strong>{formatDate(settings.date, 'long')}</strong>
                <span>{formatTimeRange(settings)}</span>
              </div>
            </div>
            <div className="snapshot-row">
              <span className="snapshot-icon">
                <MapPin size={18} aria-hidden="true" />
              </span>
              <div>
                <small>Venue</small>
                <strong>{venue}</strong>
                {settings.address ? <span>{settings.address}</span> : <span>You can add the location any time.</span>}
              </div>
            </div>
          </div>
          <Link to="/admin/settings" className="btn btn-outline btn-block">
            Update event details
          </Link>
        </section>
      </div>

      <div className="overview-grid overview-grid-lower">
        <section className="panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">At the gate</p>
              <h2>Latest activity</h2>
            </div>
            <Link to="/admin/activity" className="text-link">
              View all <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>

          {recentActivity.length === 0 ? (
            <div className="panel-empty">
              <p>Nothing yet. Scans and guest changes will appear here.</p>
            </div>
          ) : (
            <ul className="activity-mini-list">
              {recentActivity.map((entry) => (
                <li key={entry.id} className="activity-mini">
                  <span className={`activity-icon activity-${entry.outcome}`}>
                    <ActivityIcon entry={entry} />
                  </span>
                  <div className="activity-mini-copy">
                    <strong>{entry.guestName || 'Gate activity'}</strong>
                    <span>{entry.message}</span>
                  </div>
                  <time dateTime={entry.timestamp}>{formatDateTime(entry.timestamp)}</time>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">Recent guests</p>
              <h2>Newest guests</h2>
            </div>
            <Link to="/admin/guests" className="text-link">
              All guests <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>

          {recentGuests.length === 0 ? (
            <div className="panel-empty">
              <p>No guests yet. Add someone and their personal pass appears straight away.</p>
              <Link to="/admin/guests?add=1" className="btn btn-primary btn-sm">
                <Plus size={16} aria-hidden="true" />
                Add first guest
              </Link>
            </div>
          ) : (
            <ul className="recent-guest-list">
              {recentGuests.map((guest) => (
                <li key={guest.id}>
                  <span className="avatar">{initials(guest.name)}</span>
                  <div className="recent-guest-copy">
                    <strong>{guest.name}</strong>
                    <span>{guest.id}</span>
                  </div>
                  <span className={`badge badge-${guest.status === 'checked_in' ? 'green' : guest.status === 'revoked' ? 'red' : 'gold'}`}>
                    {guest.status === 'checked_in' ? 'Checked in' : guest.status === 'revoked' ? 'Revoked' : 'Waiting'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
