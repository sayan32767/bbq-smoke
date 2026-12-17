import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  History,
  Info,
  RefreshCw,
  ScanLine,
  Settings,
  Ticket,
  Trash2,
  UserCheck,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { api, formatDateTime } from '../lib/api.js';
import { useToast } from '../components/Toast.jsx';

const FILTERS = [
  { value: 'all', label: 'Everything' },
  { value: 'admitted', label: 'Admitted' },
  { value: 'denied', label: 'Denied' },
  { value: 'info', label: 'Updates' },
];

const KIND_LABELS = {
  scan: 'Gate scan',
  manual: 'Manual check-in',
  guest: 'Guest list',
  pass: 'Pass status',
  settings: 'Event settings',
};

function EntryIcon({ entry }) {
  if (entry.outcome === 'admitted') return <CheckCircle2 size={19} aria-hidden="true" />;
  if (entry.outcome === 'denied') return <XCircle size={19} aria-hidden="true" />;
  if (entry.kind === 'guest') return <UserPlus size={19} aria-hidden="true" />;
  if (entry.kind === 'manual') return <UserCheck size={19} aria-hidden="true" />;
  if (entry.kind === 'scan') return <ScanLine size={19} aria-hidden="true" />;
  if (entry.kind === 'settings') return <Settings size={19} aria-hidden="true" />;
  if (entry.kind === 'pass') return <Ticket size={19} aria-hidden="true" />;
  return <Info size={19} aria-hidden="true" />;
}

export default function ActivityPage() {
  const [filter, setFilter] = useState('all');
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [confirmId, setConfirmId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const tapsRef = useRef({ count: 0, last: 0 });
  const { notify } = useToast();

  const load = useCallback(
    async (showSpinner = true) => {
      if (showSpinner) setLoading(true);
      else setRefreshing(true);
      setError('');
      try {
        const query = filter === 'all' ? '' : `&outcome=${filter}`;
        const result = await api(`/api/admin/activity?limit=300${query}`);
        setEntries(result.activity);
      } catch (err) {
        setError(err.message || 'Could not load activity.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [filter]
  );

  useEffect(() => {
    document.title = 'Activity · Entry desk';
  }, []);

  useEffect(() => {
    load(true);
  }, [load]);

  async function handleRefresh() {
    await load(false);
    notify('Activity refreshed.', 'info');
  }

  // Triple tap on the "Gate activity." title shows or hides the remove buttons.
  function handleTitleTap() {
    const now = Date.now();
    const taps = tapsRef.current;
    const count = now - taps.last < 800 ? taps.count + 1 : 1;
    tapsRef.current = { count, last: now };
    if (count >= 3) {
      setUnlocked((value) => !value);
      setConfirmId(null);
      tapsRef.current = { count: 0, last: 0 };
    }
  }

  async function handleRemove(entry) {
    if (busyId) return;
    if (confirmId !== entry.id) {
      setConfirmId(entry.id);
      return;
    }
    setBusyId(entry.id);
    try {
      await api(`/api/admin/activity/${encodeURIComponent(entry.id)}`, { method: 'DELETE' });
      setEntries((current) => current.filter((item) => item.id !== entry.id));
      setConfirmId(null);
      notify('Activity record removed.', 'success');
    } catch (err) {
      setConfirmId(null);
      notify(err.message || 'Could not remove this record.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <p className="eyebrow">Activity</p>
          <h1 className="guest-title-tap" onClick={handleTitleTap}>
            Gate activity.
          </h1>
          <p className="admin-page-sub">A running record of gate scans, manual check-ins, guest changes and revoked passes.</p>
        </div>
        <div className="admin-head-actions">
          <button type="button" className="btn btn-outline" onClick={handleRefresh} disabled={refreshing || loading}>
            <RefreshCw size={17} className={refreshing ? 'spin' : ''} aria-hidden="true" />
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </header>

      <section className="panel activity-panel">
        <div className="activity-toolbar">
          <div className="filter-pills" role="group" aria-label="Filter activity">
            {FILTERS.map((item) => (
              <button
                key={item.value}
                type="button"
                className={`filter-pill ${filter === item.value ? 'is-active' : ''}`}
                onClick={() => setFilter(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <span className="toolbar-note">
            <History size={15} aria-hidden="true" />
            Newest first
          </span>
        </div>

        {loading ? (
          <div className="admin-loading">
            <span className="spinner" aria-label="Loading activity" />
          </div>
        ) : error ? (
          <div className="panel-empty">
            <p>{error}</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => load(true)}>
              Try again
            </button>
          </div>
        ) : entries.length === 0 ? (
          <div className="panel-empty">
            <span className="empty-icon">
              <History size={26} aria-hidden="true" />
            </span>
            <h3>Nothing yet.</h3>
            <p>
              {filter === 'all'
                ? 'Scans and guest list changes will appear here.'
                : `No ${filter === 'info' ? 'update' : filter} activity yet. Try another filter.`}
            </p>
          </div>
        ) : (
          <ul className="activity-list">
            {entries.map((entry) => (
              <li key={entry.id} className="activity-row">
                <span className={`activity-icon activity-icon-lg activity-${entry.outcome}`}>
                  <EntryIcon entry={entry} />
                </span>
                <div className="activity-row-main">
                  <div className="activity-row-title">
                    {entry.guestName ? <strong>{entry.guestName}</strong> : <strong>{KIND_LABELS[entry.kind] || 'Activity'}</strong>}
                    {entry.guestId ? <span className="mono activity-guest-id">{entry.guestId}</span> : null}
                  </div>
                  <p>{entry.message}</p>
                  <div className="activity-row-meta">
                    <span>{KIND_LABELS[entry.kind] || 'Activity'}</span>
                    <span aria-hidden="true">·</span>
                    <time dateTime={entry.timestamp}>{formatDateTime(entry.timestamp)}</time>
                  </div>
                </div>
                <span className={`badge badge-${entry.outcome === 'admitted' ? 'green' : entry.outcome === 'denied' ? 'red' : 'neutral'}`}>
                  {entry.outcome === 'admitted' ? 'Admitted' : entry.outcome === 'denied' ? 'Denied' : 'Update'}
                </span>
                {unlocked ? (
                  <button
                    type="button"
                    className={`icon-btn activity-delete-btn${confirmId === entry.id ? ' is-confirming' : ''}`}
                    onClick={() => handleRemove(entry)}
                    disabled={busyId === entry.id}
                    title={confirmId === entry.id ? 'Tap again to remove' : 'Remove this record'}
                    aria-label={confirmId === entry.id ? 'Confirm remove activity record' : 'Remove activity record'}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
