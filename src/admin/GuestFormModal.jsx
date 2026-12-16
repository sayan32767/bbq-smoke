import { useEffect, useState } from 'react';
import { AlertTriangle, Save, ShieldCheck, ShieldOff, Trash2, UserPlus } from 'lucide-react';
import Modal from '../components/Modal.jsx';
import { api } from '../lib/api.js';

const EMPTY = { name: '', email: '', phone: '', note: '', duty: '' };

export default function GuestFormModal({ open, onClose, guest, onSaved, onDeleteRequest }) {
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const isEdit = Boolean(guest);

  useEffect(() => {
    if (!open) return;
    setForm(
      guest
        ? {
            name: guest.name || '',
            email: guest.email || '',
            phone: guest.phone || '',
            note: guest.note || '',
            duty: guest.duty || '',
          }
        : EMPTY
    );
    setError('');
    setSaving(false);
    setStatusBusy(false);
  }, [open, guest]);

  function update(field) {
    return (event) => {
      setForm((current) => ({ ...current, [field]: event.target.value }));
      if (error) setError('');
    };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!form.name.trim()) {
      setError('Guest name is required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        note: form.note.trim(),
        duty: form.duty.trim(),
      };
      const data = isEdit
        ? await api(`/api/admin/guests/${encodeURIComponent(guest.id)}`, { method: 'PATCH', body: payload })
        : await api('/api/admin/guests', { method: 'POST', body: payload });
      onSaved(data.guest, data.stats, isEdit ? 'Guest updated.' : 'Guest added. Their personal pass is ready.', 'success');
      onClose();
    } catch (err) {
      setError(err.message || 'Could not save the guest.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRevokeToggle() {
    if (!guest) return;
    setStatusBusy(true);
    setError('');
    try {
      const nextRevoked = !guest.revokedAt;
      const data = await api(`/api/admin/guests/${encodeURIComponent(guest.id)}`, {
        method: 'PATCH',
        body: { revoked: nextRevoked },
      });
      onSaved(
        data.guest,
        data.stats,
        nextRevoked ? 'Pass revoked. It will no longer work at the gate.' : 'Pass restored.',
        nextRevoked ? 'info' : 'success'
      );
      onClose();
    } catch (err) {
      setError(err.message || 'Could not change the pass status.');
    } finally {
      setStatusBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow={isEdit ? guest?.id : 'New guest'}
      title={isEdit ? 'Edit guest' : 'Add a guest'}
      size="md"
    >
      <form className="modal-form" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="guest-name">
            Full name <span className="required">*</span>
          </label>
          <input
            id="guest-name"
            type="text"
            value={form.name}
            onChange={update('name')}
            maxLength={80}
            placeholder="e.g. Maya Fernandes"
            autoFocus
            autoComplete="off"
            required
          />
          <small className="field-hint">This name goes on the pass and inside the QR code.</small>
        </div>

        <div className="field-grid">
          <div className="field">
            <label htmlFor="guest-email">Email</label>
            <input
              id="guest-email"
              type="email"
              value={form.email}
              onChange={update('email')}
              maxLength={160}
              placeholder="Optional"
              autoComplete="off"
            />
          </div>
          <div className="field">
            <label htmlFor="guest-phone">Phone</label>
            <input
              id="guest-phone"
              type="tel"
              value={form.phone}
              onChange={update('phone')}
              maxLength={40}
              placeholder="Optional"
              autoComplete="off"
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="guest-duty">Duty on the day</label>
          <input
            id="guest-duty"
            type="text"
            value={form.duty}
            onChange={update('duty')}
            maxLength={80}
            placeholder="e.g. Grill master, Marinades, Set up plates…"
            autoComplete="off"
          />
          <small className="field-hint">What this person will handle at the party. Free text.</small>
        </div>

        <div className="field">
          <label htmlFor="guest-note">Private note</label>
          <textarea
            id="guest-note"
            rows={2}
            value={form.note}
            onChange={update('note')}
            maxLength={200}
            placeholder="Allergies or dietary needs…"
          />
          <small className="field-hint">Only staff can see this. It does not appear on the pass.</small>
        </div>

        {isEdit && guest ? (
          <div className={`status-box ${guest.revokedAt ? 'status-box-danger' : 'status-box-ok'}`}>
            <span className="status-box-icon">
              {guest.revokedAt ? <ShieldOff size={19} aria-hidden="true" /> : <ShieldCheck size={19} aria-hidden="true" />}
            </span>
            <div className="status-box-copy">
              <strong>{guest.revokedAt ? 'This pass is revoked.' : 'This pass is active. Good to go.'}</strong>
              <p>
                {guest.revokedAt
                  ? 'The gate will deny it. Restore the pass if needed.'
                  : guest.checkedInAt
                    ? 'This guest is already inside. Revoking the pass blocks any further entry attempts.'
                    : 'Revoke the pass to deny entry, even if someone flashes the QR code.'}
              </p>
            </div>
            <button
              type="button"
              className={`btn btn-sm ${guest.revokedAt ? 'btn-outline' : 'btn-danger-outline'}`}
              onClick={handleRevokeToggle}
              disabled={statusBusy || saving}
            >
              {statusBusy ? 'Working…' : guest.revokedAt ? 'Restore pass' : 'Revoke pass'}
            </button>
          </div>
        ) : null}

        {error ? (
          <p className="field-error form-alert" role="alert">
            <AlertTriangle size={16} aria-hidden="true" />
            {error}
          </p>
        ) : null}

        <div className="modal-form-actions">
          {isEdit && guest ? (
            <button
              type="button"
              className="btn btn-danger-ghost btn-sm"
              onClick={() => onDeleteRequest(guest)}
              disabled={saving || statusBusy}
            >
              <Trash2 size={16} aria-hidden="true" />
              Delete guest
            </button>
          ) : (
            <span className="modal-form-note">
              <UserPlus size={15} aria-hidden="true" />
              A unique QR pass appears automatically. No extra steps.
            </span>
          )}
          <div className="modal-form-buttons">
            <button type="button" className="btn btn-outline" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving || statusBusy}>
              <Save size={17} aria-hidden="true" />
              {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Add guest & create pass'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
