import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Check,
  Download,
  FileDown,
  Mail,
  Link2,
  Pencil,
  Plus,
  Search,
  Ticket,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import Modal from '../components/Modal.jsx';
import { useToast } from '../components/Toast.jsx';
import { MAIL_UI_AVAILABLE, api, copyText, formatDateTime } from '../lib/api.js';
import GuestFormModal from './GuestFormModal.jsx';
import ImportModal from './ImportModal.jsx';
import MailUnlockModal from './MailUnlockModal.jsx';

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'waiting', label: 'Waiting' },
  { value: 'checked_in', label: 'Checked in' },
  { value: 'revoked', label: 'Revoked' },
];

function initials(name) {
  return String(name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

function StatusBadge({ guest }) {
  if (guest.revokedAt) {
    return (
      <span className="badge badge-red">
        <span className="badge-dot" /> Revoked
      </span>
    );
  }
  if (guest.checkedOutAt) {
    return (
      <div className="status-stack">
        <span className="badge badge-gold">
          <span className="badge-dot" /> Checked out
        </span>
        {guest.checkedInAt ? <small>In: {formatDateTime(guest.checkedInAt)}</small> : null}
        <small>Out: {formatDateTime(guest.checkedOutAt)}</small>
      </div>
    );
  }
  if (guest.checkedInAt) {
    return (
      <div className="status-stack">
        <span className="badge badge-green">
          <span className="badge-dot" /> Checked in
        </span>
        <small>{formatDateTime(guest.checkedInAt)}</small>
      </div>
    );
  }
  return (
    <span className="badge badge-gold">
      <span className="badge-dot" /> Waiting
    </span>
  );
}

export default function GuestsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const addOpen = searchParams.get('add') === '1';
  const [guests, setGuests] = useState([]);
  const [stats, setStats] = useState({ total: 0, active: 0, revoked: 0, checkedIn: 0, waiting: 0, attendanceRate: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [editingGuest, setEditingGuest] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [mailGuest, setMailGuest] = useState(null);
  const [mailAllOpen, setMailAllOpen] = useState(false);
  const [mailAllBusy, setMailAllBusy] = useState(false);
  const [emailedId, setEmailedId] = useState(null);
  const { notify } = useToast();

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const data = await api('/api/admin/guests');
      setGuests(data.guests);
      setStats(data.stats);
    } catch (err) {
      setError(err.message || 'Could not load the guest list.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'Guests · Entry desk';
    load();
  }, [load]);

  function openAdd() {
    setSearchParams({ add: '1' });
  }

  function closeAdd() {
    const next = new URLSearchParams(searchParams);
    next.delete('add');
    setSearchParams(next, { replace: true });
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return guests.filter((guest) => {
      if (filter !== 'all' && guest.status !== filter) return false;
      if (!q) return true;
      return [guest.name, guest.email, guest.phone, guest.id, guest.note, guest.duty].some((value) =>
        String(value || '').toLowerCase().includes(q)
      );
    });
  }, [guests, filter, query]);

  const filterCounts = {
    all: stats.total,
    waiting: stats.waiting,
    checked_in: stats.checkedIn,
    revoked: stats.revoked,
  };

  function updateGuestInList(updated, nextStats) {
    setGuests((current) =>
      current.some((guest) => guest.id === updated.id)
        ? current.map((guest) => (guest.id === updated.id ? updated : guest))
        : [updated, ...current]
    );
    if (nextStats) setStats(nextStats);
  }

  function handleSaved(guest, nextStats, message, tone = 'success') {
    updateGuestInList(guest, nextStats);
    notify(message, tone);
  }

  async function handleCheckIn(guest) {
    setBusyId(guest.id);
    try {
      const data = await api(`/api/admin/guests/${encodeURIComponent(guest.id)}/checkin`, { method: 'POST' });
      updateGuestInList(data.guest, data.stats);
      notify(`${guest.name} is checked in.`, 'success');
    } catch (err) {
      notify(err.message || 'Could not check in this guest.', 'error');
      if (err.status === 409 || err.status === 404) load(true);
    } finally {
      setBusyId(null);
    }
  }

  async function handleCheckOut(guest) {
    setBusyId(guest.id);
    try {
      const data = await api(`/api/admin/guests/${encodeURIComponent(guest.id)}/checkout`, { method: 'POST' });
      updateGuestInList(data.guest, data.stats);
      notify(`${guest.name} is checked out.`, 'info');
    } catch (err) {
      notify(err.message || 'Could not check out this guest.', 'error');
      if (err.status === 409 || err.status === 404) load(true);
    } finally {
      setBusyId(null);
    }
  }

  async function handleUndoCheckIn(guest) {
    setBusyId(guest.id);
    try {
      const data = await api(`/api/admin/guests/${encodeURIComponent(guest.id)}/undo-checkin`, { method: 'POST' });
      updateGuestInList(data.guest, data.stats);
      notify(`${guest.name} was reset to waiting.`, 'info');
    } catch (err) {
      notify(err.message || 'Could not reset check-in.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleCopyLink(guest) {
    try {
      const link = `${window.location.origin}/pass/${guest.token}`;
      await copyText(link);
      setCopiedId(guest.id);
      notify(`Pass link copied for ${guest.name}.`, 'success');
      window.setTimeout(() => setCopiedId((current) => (current === guest.id ? null : current)), 1800);
    } catch {
      notify('Could not copy the link. Open the pass and copy the address instead.', 'error');
    }
  }

  async function sendPassToGuest(guest) {
    setBusyId(guest.id);
    try {
      const data = await api(`/api/admin/guests/${encodeURIComponent(guest.id)}/email-pass`, { method: 'POST', body: {} });
      if (data.guest) updateGuestInList(data.guest, data.stats);
      setEmailedId(guest.id);
      window.setTimeout(() => setEmailedId((current) => (current === guest.id ? null : current)), 4000);
      notify(`Pass emailed to ${guest.email || guest.name}.`, 'success');
    } catch (err) {
      if (err.status === 423) {
        setMailGuest(guest);
        return;
      }
      notify(err.message || 'Could not email this pass.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function sendAllPasses() {
    setMailAllBusy(true);
    try {
      const data = await api('/api/admin/mail/send-all', { method: 'POST', body: {} });
      notify(
        `Emailed ${data.sent} pass${data.sent === 1 ? '' : 'es'}. ${data.failed} failed. ${data.skippedNoEmail} guest(s) have no email.`,
        data.failed ? 'error' : 'success',
      );
      load(true);
      setMailAllOpen(false);
    } catch (err) {
      if (err.status === 423) {
        setMailAllOpen(false);
        setMailGuest(null);
        return;
      }
      notify(err.message || 'Could not send all passes.', 'error');
    } finally {
      setMailAllBusy(false);
    }
  }

  function handleDeleteRequest(guest) {
    setEditingGuest(null);
    setDeleteTarget(guest);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const data = await api(`/api/admin/guests/${encodeURIComponent(deleteTarget.id)}`, { method: 'DELETE' });
      setGuests((current) => current.filter((guest) => guest.id !== deleteTarget.id));
      if (data.stats) setStats(data.stats);
      notify(`${deleteTarget.name} and their pass have been deleted.`, 'success');
      setDeleteTarget(null);
    } catch (err) {
      notify(err.message || 'Could not delete this guest.', 'error');
    } finally {
      setDeleting(false);
    }
  }

  const hasGuests = guests.length > 0;
  const isFiltered = Boolean(query.trim()) || filter !== 'all';

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <p className="eyebrow">The guest list</p>
          <h1>Guests and passes.</h1>
          <p className="admin-page-sub">Every guest gets one personal pass. Add them here, then print or share it. No pass, no entry.</p>
        </div>
        <div className="admin-head-actions guest-head-actions">
          <button type="button" className="btn btn-outline" onClick={() => setImportOpen(true)}>
            <Upload size={17} aria-hidden="true" />
            Import CSV
          </button>
          <a className="btn btn-outline" href="/api/admin/guests/export.csv" download>
            <Download size={17} aria-hidden="true" />
            Export CSV
          </a>
          <a className="btn btn-outline" href="/api/admin/passes.zip" download>
            <FileDown size={17} aria-hidden="true" />
            All pass images
          </a>
          {MAIL_UI_AVAILABLE ? (
            <button type="button" className="btn btn-outline" onClick={() => setMailAllOpen(true)} disabled={mailAllBusy}>
              <Mail size={17} aria-hidden="true" />
              Email all passes
            </button>
          ) : null}
          <button type="button" className="btn btn-primary" onClick={openAdd}>
            <Plus size={18} aria-hidden="true" />
            Add guest
          </button>
        </div>
      </header>

      <section className="panel guests-panel">
        <div className="guests-toolbar">
          <div className="search-box">
            <Search size={18} aria-hidden="true" />
            <label className="sr-only" htmlFor="guest-search">
              Search guests
            </label>
            <input
              id="guest-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name, email, phone, duty or pass ID"
            />
            {query ? (
              <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="Clear search">
                <X size={16} />
              </button>
            ) : null}
          </div>

          <div className="filter-pills" role="group" aria-label="Filter guests">
            {FILTERS.map((item) => (
              <button
                key={item.value}
                type="button"
                className={`filter-pill ${filter === item.value ? 'is-active' : ''}`}
                onClick={() => setFilter(item.value)}
              >
                {item.label}
                <span>{filterCounts[item.value]}</span>
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="admin-loading">
            <span className="spinner" aria-label="Loading guests" />
          </div>
        ) : error ? (
          <div className="panel-empty">
            <h3>Could not load the guest list.</h3>
            <p>{error}</p>
            <button type="button" className="btn btn-primary" onClick={() => load()}>
              Try again
            </button>
          </div>
        ) : !hasGuests ? (
          <div className="panel-empty guests-empty">
            <span className="empty-icon">
              <Ticket size={28} aria-hidden="true" />
            </span>
            <h3>No guests yet.</h3>
            <p>Add your first guest and their personal QR pass appears straight away.</p>
            <div className="empty-actions">
              <button type="button" className="btn btn-primary" onClick={openAdd}>
                <Plus size={18} aria-hidden="true" />
                Add first guest
              </button>
              <button type="button" className="btn btn-outline" onClick={() => setImportOpen(true)}>
                <Upload size={17} aria-hidden="true" />
                Import a CSV
              </button>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="panel-empty">
            <span className="empty-icon">
              <Users size={26} aria-hidden="true" />
            </span>
            <h3>No guests match that.</h3>
            <p>Try a different search or clear the filters.</p>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                setQuery('');
                setFilter('all');
              }}
            >
              Clear search &amp; filters
            </button>
          </div>
        ) : (
          <>
            <div className="table-meta">
              Showing {filtered.length} of {guests.length} guest{guests.length === 1 ? '' : 's'}
              {isFiltered ? ' (filtered)' : ''}
            </div>
            <div className="table-wrap">
              <table className="guest-table">
                <thead>
                  <tr>
                    <th>Guest</th>
                    <th>Contact</th>
                    <th>Duty</th>
                    <th>Pass ID</th>
                    <th>Status</th>
                    <th className="align-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((guest) => (
                    <tr key={guest.id}>
                      <td data-label="Guest">
                        <div className="guest-cell">
                          <span className="avatar">{initials(guest.name)}</span>
                          <div className="guest-cell-copy">
                            <strong>{guest.name}</strong>
                            {guest.note ? (
                              <small className="guest-note" title={guest.note}>
                                {guest.note}
                              </small>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td data-label="Contact">
                        <div className="contact-cell">
                          {guest.email ? <span>{guest.email}</span> : null}
                          {guest.phone ? <span>{guest.phone}</span> : null}
                          {!guest.email && !guest.phone ? <span className="muted">No contact added</span> : null}
                        </div>
                      </td>
                      <td data-label="Duty">
                        {Array.isArray(guest.duties) && guest.duties.length > 0 ? (
                          <div className="duty-chips">
                            {guest.duties.map((d) => (
                              <span className="duty-chip" key={d}>
                                {d}
                              </span>
                            ))}
                          </div>
                        ) : guest.duty ? (
                          <div className="duty-chips">
                            {guest.duty
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean)
                              .map((d) => (
                                <span className="duty-chip" key={d}>
                                  {d}
                                </span>
                              ))}
                          </div>
                        ) : (
                          <span className="muted">Not assigned</span>
                        )}
                      </td>
                      <td data-label="Pass ID">
                        <span className="mono pass-id-chip">{guest.id}</span>
                      </td>
                      <td data-label="Status">
                        <StatusBadge guest={guest} />
                        {MAIL_UI_AVAILABLE && guest.passEmailedAt ? (
                          <small className="guest-note">Pass emailed {formatDateTime(guest.passEmailedAt)}</small>
                        ) : null}
                      </td>
                      <td data-label="Actions" className="align-right">
                        <div className="row-actions">
                          {guest.status === 'waiting' ? (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => handleCheckIn(guest)}
                              disabled={busyId === guest.id}
                            >
                              <UserCheck size={16} aria-hidden="true" />
                              {busyId === guest.id ? 'Checking…' : 'Check in'}
                            </button>
                          ) : null}
                          {guest.status === 'checked_in' ? (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => handleCheckOut(guest)}
                              disabled={busyId === guest.id}
                            >
                              {busyId === guest.id ? 'Checking…' : 'Check out'}
                            </button>
                          ) : null}
                          {guest.status === 'checked_in' || guest.status === 'checked_out' ? (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => handleUndoCheckIn(guest)}
                              disabled={busyId === guest.id}
                              title="Reset check-in and check-out back to waiting"
                            >
                              Undo check-in
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => handleCopyLink(guest)}
                            title="Copy pass link"
                            aria-label={`Copy pass link for ${guest.name}`}
                          >
                            {copiedId === guest.id ? <Check size={17} aria-hidden="true" /> : <Link2 size={17} aria-hidden="true" />}
                          </button>
                          {MAIL_UI_AVAILABLE ? (
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => sendPassToGuest(guest)}
                            disabled={busyId === guest.id || guest.status === 'revoked'}
                            title={guest.email ? `Email pass to ${guest.email}` : 'This guest has no email address'}
                            aria-label={`Email pass to ${guest.name}`}
                          >
                            {emailedId === guest.id ? <Check size={17} aria-hidden="true" /> : <Mail size={17} aria-hidden="true" />}
                          </button>
                          ) : null}
                          <a
                            className="icon-btn"
                            href={guest.imageUrl || guest.pdfUrl}
                            download
                            title="Download pass image"
                            aria-label={`Download pass image for ${guest.name}`}
                          >
                            <FileDown size={17} aria-hidden="true" />
                          </a>
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => setEditingGuest(guest)}
                            title="Edit guest"
                            aria-label={`Edit ${guest.name}`}
                          >
                            <Pencil size={17} aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <GuestFormModal
        open={addOpen || Boolean(editingGuest)}
        guest={editingGuest}
        onClose={() => {
          if (addOpen) closeAdd();
          setEditingGuest(null);
        }}
        onSaved={handleSaved}
        onDeleteRequest={handleDeleteRequest}
      />

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={() => load(true)}
      />

      {MAIL_UI_AVAILABLE ? (
      <MailUnlockModal
        open={Boolean(mailGuest)}
        guestName={mailGuest?.name}
        onClose={() => setMailGuest(null)}
        onUnlocked={() => {
          const guest = mailGuest;
          setMailGuest(null);
          if (guest) sendPassToGuest(guest);
        }}
      />

      ) : null}
      {MAIL_UI_AVAILABLE ? (
      <Modal
        open={mailAllOpen}
        onClose={() => {
          if (!mailAllBusy) setMailAllOpen(false);
        }}
        eyebrow="Email passes"
        title="Email all passes?"
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setMailAllOpen(false)} disabled={mailAllBusy}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={sendAllPasses} disabled={mailAllBusy}>
              <Mail size={17} aria-hidden="true" />
              {mailAllBusy ? 'Sending…' : 'Send to all guests with email'}
            </button>
          </>
        }
      >
        <p className="confirm-copy">
          Every guest with an email address gets their pass image. Guests without an email are skipped. This can take a
          minute if the list is long.
        </p>
      </Modal>
      ) : null}

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        eyebrow="Delete guest"
        title="Delete this guest and their pass?"
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Keep guest
            </button>
            <button type="button" className="btn btn-danger" onClick={confirmDelete} disabled={deleting}>
              {deleting ? 'Deleting…' : 'Yes, delete guest'}
            </button>
          </>
        }
      >
        <p className="confirm-copy">
          <strong>{deleteTarget?.name}</strong> ({deleteTarget?.id}) will be removed from the guest list. Their QR pass and pass
          link stop working immediately. This cannot be undone.
        </p>
        {deleteTarget?.checkedInAt ? (
          <p className="confirm-warning">This guest is currently checked in. Deleting them will also remove that attendance.</p>
        ) : null}
      </Modal>
    </div>
  );
}
