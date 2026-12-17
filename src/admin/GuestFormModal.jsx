import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Plus, Save, ShieldCheck, ShieldOff, Trash2, UserPlus, X } from 'lucide-react';
import Modal from '../components/Modal.jsx';
import { api } from '../lib/api.js';

const EMPTY = { name: '', email: '', phone: '', note: '', duties: [] };

function parseDuties(guest) {
  if (!guest) return [];
  if (Array.isArray(guest.duties) && guest.duties.length > 0) return guest.duties;
  if (typeof guest.duty === 'string' && guest.duty.trim()) {
    return guest.duty
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function formatDuty(raw) {
  const s = String(raw || '').trim().slice(0, 40);
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}

export default function GuestFormModal({ open, onClose, guest, onSaved, onDeleteRequest }) {
  const [form, setForm] = useState(EMPTY);
  const [dutyInput, setDutyInput] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const tapsRef = useRef({ count: 0, last: 0 });
  const isEdit = Boolean(guest);
  const locked = isEdit && !unlocked;

  useEffect(() => {
    if (!open) return;
    setForm(
      guest
        ? {
            name: guest.name || '',
            email: guest.email || '',
            phone: guest.phone || '',
            note: guest.note || '',
            duties: parseDuties(guest),
          }
        : EMPTY
    );
    setDutyInput('');
    setError('');
    setSaving(false);
    setStatusBusy(false);
    setUnlocked(false);
    tapsRef.current = { count: 0, last: 0 };
  }, [open, guest]);

  // Triple tap on the "Edit guest" title locks or unlocks name, email, phone and delete.
  function handleTitleTap() {
    if (!isEdit) return;
    const now = Date.now();
    const taps = tapsRef.current;
    const count = now - taps.last < 800 ? taps.count + 1 : 1;
    tapsRef.current = { count, last: now };
    if (count >= 3) {
      setUnlocked((value) => !value);
      tapsRef.current = { count: 0, last: 0 };
    }
  }

  function update(field) {
    return (event) => {
      setForm((current) => ({ ...current, [field]: event.target.value }));
      if (error) setError('');
    };
  }

  function addDuty(raw) {
    const formatted = formatDuty(raw);
    if (!formatted) return;
    setForm((current) => {
      if (current.duties.some((d) => d.toLowerCase() === formatted.toLowerCase())) return current;
      return { ...current, duties: [...current.duties, formatted].slice(0, 12) };
    });
    setDutyInput('');
  }

  function removeDuty(dutyToRemove) {
    setForm((current) => ({
      ...current,
      duties: current.duties.filter((d) => d !== dutyToRemove),
    }));
  }

  function handleDutyKeyDown(event) {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      addDuty(dutyInput);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!form.name.trim()) {
      setError('Guest name is required.');
      return;
    }
    const pending = formatDuty(dutyInput);
    const finalDuties =
      pending && !form.duties.some((d) => d.toLowerCase() === pending.toLowerCase())
        ? [...form.duties, pending].slice(0, 12)
        : form.duties;
    setSaving(true);
    setError('');
    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        note: form.note.trim(),
        duties: finalDuties,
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
      title={
        isEdit ? (
          <span className="guest-title-tap" onClick={handleTitleTap}>
            Edit guest
          </span>
        ) : (
          'Add a guest'
        )
      }
      size="md"
    >
      <form className="modal-form" onSubmit={handleSubmit} noValidate>
        {!locked ? (
          <>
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
                autoFocus={!isEdit}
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
          </>
        ) : null}

        <div className="field">
          <label htmlFor="guest-duty">Duties on the day</label>
          <div className="duty-input-row">
            <input
              id="guest-duty"
              type="text"
              value={dutyInput}
              onChange={(e) => setDutyInput(e.target.value)}
              onKeyDown={handleDutyKeyDown}
              maxLength={40}
              placeholder="Type a duty and press Enter…"
              autoComplete="off"
            />
            <button type="button" className="btn btn-outline btn-sm" onClick={() => addDuty(dutyInput)}>
              <Plus size={14} aria-hidden="true" />
              Add
            </button>
          </div>
          {form.duties.length > 0 ? (
            <div className="duty-chips" style={{ marginTop: '8px' }}>
              {form.duties.map((d) => (
                <span className="duty-chip" key={d}>
                  {d}
                  <button
                    type="button"
                    className="duty-chip-remove"
                    onClick={() => removeDuty(d)}
                    aria-label={`Remove ${d}`}
                  >
                    <X size={12} aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          ) : null}
          <small className="field-hint">Press Enter after each duty to add multiple.</small>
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
          {isEdit && guest && unlocked ? (
            <button
              type="button"
              className="btn btn-danger-ghost btn-sm"
              onClick={() => onDeleteRequest(guest)}
              disabled={saving || statusBusy}
            >
              <Trash2 size={16} aria-hidden="true" />
              Delete guest
            </button>
          ) : !isEdit ? (
            <span className="modal-form-note">
              <UserPlus size={15} aria-hidden="true" />
              A unique QR pass appears automatically. No extra steps.
            </span>
          ) : null}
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
