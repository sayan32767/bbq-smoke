import { useState } from 'react';
import { Lock, Mail } from 'lucide-react';
import Modal from '../components/Modal.jsx';
import { api } from '../lib/api.js';

/**
 * Asks for the separate mail passphrase before any pass email is sent.
 * onUnlocked(passphrase) is called after the server accepts it.
 */
export default function MailUnlockModal({ open, onClose, onUnlocked, guestName }) {
  const [passphrase, setPassphrase] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    if (!passphrase) {
      setError('Enter the mail passphrase.');
      return;
    }
    setBusy(true);
    try {
      await api('/api/admin/mail/unlock', { method: 'POST', body: { passphrase } });
      const value = passphrase;
      setPassphrase('');
      onUnlocked(value);
    } catch (err) {
      setError(err.message || 'Could not unlock email sending.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!busy) {
          setPassphrase('');
          setError('');
          onClose();
        }
      }}
      eyebrow="Email passes"
      title={guestName ? `Email pass to ${guestName}` : 'Unlock email sending'}
      size="sm"
      footer={null}
    >
      <form onSubmit={handleSubmit} noValidate>
        <p className="confirm-copy">
          Sending passes by email needs the mail passphrase. This is separate from your admin passcode. You stay
          unlocked for 30 minutes.
        </p>
        <div className="field">
          <label htmlFor="mailPassphrase">Mail passphrase</label>
          <input
            id="mailPassphrase"
            type="password"
            value={passphrase}
            onChange={(event) => {
              setPassphrase(event.target.value);
              if (error) setError('');
            }}
            autoComplete="current-password"
            autoFocus
          />
          <small className="field-hint">
            Not set yet? Set it in <strong>Event settings → Mail passphrase</strong>.
          </small>
        </div>
        {error ? (
          <p className="field-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="modal-actions-row">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setPassphrase('');
              setError('');
              onClose();
            }}
            disabled={busy}
          >
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? <Lock size={17} aria-hidden="true" /> : <Mail size={17} aria-hidden="true" />}
            {busy ? 'Unlocking…' : 'Unlock and send'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
