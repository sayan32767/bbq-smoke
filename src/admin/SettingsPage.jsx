import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  Check,
  Clock,
  ExternalLink,
  KeyRound,
  Mail,
  MapPin,
  Save,
  Settings,
  ShieldAlert,
  Ticket,
  Trash2,
} from 'lucide-react';
import { MAIL_UI_AVAILABLE, api, formatDate, formatTimeRange } from '../lib/api.js';
import { useToast } from '../components/Toast.jsx';

const EMPTY_FORM = {
  eventName: '',
  tagline: '',
  description: '',
  hostName: '',
  date: '',
  startTime: '',
  endTime: '',
  venueName: '',
  address: '',
  locationUrl: '',
  dressCode: '',
  rsvpContact: '',
  passNote: '',
};

export default function SettingsPage() {
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedAt, setSavedAt] = useState(null);
  const [passcodeForm, setPasscodeForm] = useState({ currentPasscode: '', newPasscode: '', confirmPasscode: '' });
  const [mailForm, setMailForm] = useState({ currentPassphrase: '', newPassphrase: '', confirmPassphrase: '' });
  const [mailError, setMailError] = useState('');
  const [mailBusy, setMailBusy] = useState(false);
  const [mailStatus, setMailStatus] = useState(null);
  const [passcodeError, setPasscodeError] = useState('');
  const [passcodeBusy, setPasscodeBusy] = useState(false);
  const [clearPasscode, setClearPasscode] = useState('');
  const [clearError, setClearError] = useState('');
  const [clearBusy, setClearBusy] = useState(false);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [dangerUnlocked, setDangerUnlocked] = useState(false);
  const { notify } = useToast();

  useEffect(() => {
    document.title = 'Event settings · Entry desk';
    let active = true;
    api('/api/admin/settings')
      .then((data) => {
        if (active) setForm({ ...EMPTY_FORM, ...data.settings });
      })
      .catch((err) => {
        if (active) setLoadError(err.message || 'Could not load event settings.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    if (MAIL_UI_AVAILABLE) {
      api('/api/admin/mail/status')
        .then((data) => {
          if (active) setMailStatus(data);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, []);

  function update(field) {
    return (event) => {
      setForm((current) => ({ ...current, [field]: event.target.value }));
      if (savedAt) setSavedAt(null);
      if (error) setError('');
    };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const data = await api('/api/admin/settings', { method: 'PUT', body: form });
      setForm({ ...EMPTY_FORM, ...data.settings });
      setSavedAt(new Date());
      notify('Event details saved.', 'success');
    } catch (err) {
      setError(err.message || 'Could not save event details.');
    } finally {
      setSaving(false);
    }
  }

  function updatePasscode(field) {
    return (event) => {
      setPasscodeForm((current) => ({ ...current, [field]: event.target.value }));
      if (passcodeError) setPasscodeError('');
    };
  }

  async function handleChangePasscode(event) {
    event.preventDefault();
    setPasscodeError('');
    if (!passcodeForm.currentPasscode) { setPasscodeError('Enter your current passcode.'); return; }
    if (passcodeForm.newPasscode.length < 8) { setPasscodeError('The new passcode must be at least 8 characters.'); return; }
    if (passcodeForm.newPasscode !== passcodeForm.confirmPasscode) { setPasscodeError('The new passcode and the repeat do not match.'); return; }
    setPasscodeBusy(true);
    try {
      await api('/api/admin/passcode', { method: 'POST', body: { currentPasscode: passcodeForm.currentPasscode, newPasscode: passcodeForm.newPasscode } });
      setPasscodeForm({ currentPasscode: '', newPasscode: '', confirmPasscode: '' });
      notify('Passcode changed. Use the new passcode next time you sign in.', 'success');
    } catch (err) {
      setPasscodeError(err.message || 'Could not change the passcode.');
    } finally {
      setPasscodeBusy(false);
    }
  }

  function updateMail(field) {
    return (event) => {
      setMailForm((current) => ({ ...current, [field]: event.target.value }));
      if (mailError) setMailError('');
    };
  }

  async function handleChangeMailPassphrase(event) {
    event.preventDefault();
    setMailError('');
    const isFirstSetup = mailStatus && !mailStatus.hasPassphrase;
    if (!isFirstSetup && !mailForm.currentPassphrase) { setMailError('Enter your current mail passphrase.'); return; }
    if (mailForm.newPassphrase.length < 8) { setMailError('The new mail passphrase must be at least 8 characters.'); return; }
    if (mailForm.newPassphrase !== mailForm.confirmPassphrase) { setMailError('The new mail passphrase and the repeat do not match.'); return; }
    setMailBusy(true);
    try {
      await api('/api/admin/mail-passphrase', { method: 'POST', body: { currentPassphrase: mailForm.currentPassphrase, newPassphrase: mailForm.newPassphrase } });
      setMailForm({ currentPassphrase: '', newPassphrase: '', confirmPassphrase: '' });
      setMailStatus((current) => (current ? { ...current, hasPassphrase: true, unlocked: true } : current));
      notify('Mail passphrase saved. Use it to unlock email sending.', 'success');
    } catch (err) {
      setMailError(err.message || 'Could not save the mail passphrase.');
    } finally {
      setMailBusy(false);
    }
  }

  async function handleClearDatabase(event) {
    event.preventDefault();
    setClearError('');
    if (!confirmingClear) { setConfirmingClear(true); return; }
    if (!clearPasscode) { setClearError('Enter the admin passcode to clear the database.'); return; }
    setClearBusy(true);
    try {
      const data = await api('/api/admin/clear-database', { method: 'POST', body: { passcode: clearPasscode } });
      setClearPasscode('');
      setConfirmingClear(false);
      notify(`Database cleared. Removed ${data.removedGuests} guest(s) and ${data.removedActivity} activity record(s).`, 'success');
    } catch (err) {
      setClearError(err.message || 'Could not clear the database.');
    } finally {
      setClearBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="admin-page">
        <div className="admin-loading">
          <span className="spinner" aria-label="Loading settings" />
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="admin-page">
        <div className="admin-error-card">
          <h2>Could not load event settings.</h2>
          <p>{loadError}</p>
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  const venue = form.venueName || 'Location to be announced';

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <p className="eyebrow">Event settings</p>
          <h1
            onClick={(e) => {
              if (e.detail >= 3) setDangerUnlocked((prev) => !prev);
            }}
            style={{ userSelect: 'none' }}
          >
            Event details.
          </h1>
          <p className="admin-page-sub">These details appear on the public page and on every pass you print. Keep them accurate.</p>
        </div>
        <div className="admin-head-actions">
          <a href="/" target="_blank" rel="noreferrer" className="btn btn-outline">
            <ExternalLink size={17} aria-hidden="true" />
            View event page
          </a>
        </div>
      </header>

      <form className="settings-layout" onSubmit={handleSubmit} noValidate>
        <div className="settings-form">
          <section className="panel form-panel">
            <div className="form-section-head">
              <span className="form-section-icon">
                <Ticket size={19} aria-hidden="true" />
              </span>
              <div>
                <h2>The party</h2>
                <p>Name the event and add a short line for the page.</p>
              </div>
            </div>

            <div className="field-grid">
              <div className="field field-full">
                <label htmlFor="eventName">
                  Event name <span className="required">*</span>
                </label>
                <input
                  id="eventName"
                  type="text"
                  value={form.eventName}
                  onChange={update('eventName')}
                  maxLength={60}
                  placeholder="e.g. The Backyard BBQ"
                  required
                />
                <small className="field-hint">Used as the big headline and on every pass.</small>
              </div>
              <div className="field field-full">
                <label htmlFor="tagline">Tagline</label>
                <input
                  id="tagline"
                  type="text"
                  value={form.tagline}
                  onChange={update('tagline')}
                  maxLength={140}
                  placeholder="Good food and cold drinks."
                />
              </div>
              <div className="field field-full">
                <label htmlFor="description">Short description</label>
                <textarea
                  id="description"
                  rows={4}
                  value={form.description}
                  onChange={update('description')}
                  maxLength={700}
                  placeholder="Tell guests what to expect."
                />
              </div>
              <div className="field">
                <label htmlFor="hostName">Host name</label>
                <input
                  id="hostName"
                  type="text"
                  value={form.hostName}
                  onChange={update('hostName')}
                  maxLength={80}
                  placeholder="Optional"
                />
              </div>
              <div className="field">
                <label htmlFor="rsvpContact">Contact for guest questions</label>
                <input
                  id="rsvpContact"
                  type="text"
                  value={form.rsvpContact}
                  onChange={update('rsvpContact')}
                  maxLength={120}
                  placeholder="Phone, email or both"
                />
              </div>
            </div>
          </section>

          <section className="panel form-panel">
            <div className="form-section-head">
              <span className="form-section-icon">
                <MapPin size={19} aria-hidden="true" />
              </span>
              <div>
                <h2>When &amp; where</h2>
                <p>Not sure about the location yet? Leave it blank. The site will say “Location to be announced”. </p>
              </div>
            </div>

            <div className="field-grid field-grid-3">
              <div className="field">
                <label htmlFor="date">Date</label>
                <input id="date" type="date" value={form.date} onChange={update('date')} />
              </div>
              <div className="field">
                <label htmlFor="startTime">Starts</label>
                <input id="startTime" type="time" value={form.startTime} onChange={update('startTime')} />
              </div>
              <div className="field">
                <label htmlFor="endTime">Ends</label>
                <input id="endTime" type="time" value={form.endTime} onChange={update('endTime')} />
              </div>
              <div className="field field-full">
                <label htmlFor="venueName">Venue name</label>
                <input
                  id="venueName"
                  type="text"
                  value={form.venueName}
                  onChange={update('venueName')}
                  maxLength={100}
                  placeholder="e.g. The Lakeside Garden"
                />
              </div>
              <div className="field field-full">
                <label htmlFor="address">Full address</label>
                <input
                  id="address"
                  type="text"
                  value={form.address}
                  onChange={update('address')}
                  maxLength={220}
                  placeholder="Street, area, city"
                />
              </div>
              <div className="field field-full">
                <label htmlFor="locationUrl">Map link</label>
                <input
                  id="locationUrl"
                  type="url"
                  value={form.locationUrl}
                  onChange={update('locationUrl')}
                  maxLength={500}
                  placeholder="https://maps.google.com/..."
                />
                <small className="field-hint">Optional. Must start with http:// or https://. Adds an “Open in maps” link.</small>
              </div>
            </div>
          </section>

          <section className="panel form-panel">
            <div className="form-section-head">
              <span className="form-section-icon">
                <Settings size={19} aria-hidden="true" />
              </span>
              <div>
                <h2>Guest information</h2>
                <p>The small details guests will see.</p>
              </div>
            </div>

            <div className="field-grid">
              <div className="field field-full">
                <label htmlFor="dressCode">Dress code</label>
                <input
                  id="dressCode"
                  type="text"
                  value={form.dressCode}
                  onChange={update('dressCode')}
                  maxLength={100}
                  placeholder="Come as you are."
                />
              </div>
              <div className="field field-full">
                <label htmlFor="passNote">Rule printed on every pass</label>
                <textarea
                  id="passNote"
                  rows={2}
                  value={form.passNote}
                  onChange={update('passNote')}
                  maxLength={220}
                  placeholder="One pass per guest. One scan only. No pass, no entry."
                />
              </div>
            </div>
          </section>

          <div className="settings-save-bar">
            <div className="settings-save-copy">
              {error ? (
                <p className="field-error" role="alert">
                  {error}
                </p>
              ) : savedAt ? (
                <p className="save-success" role="status">
                  <Check size={17} aria-hidden="true" />
                  All changes saved.
                </p>
              ) : (
                <p>Changes go live as soon as you save.</p>
              )}
            </div>
            <button type="submit" className="btn btn-primary btn-lg" disabled={saving}>
              <Save size={18} aria-hidden="true" />
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </div>

        <aside className="settings-preview">
          <div className="preview-card">
            <p className="eyebrow">Live preview</p>
            <h3>How it looks out there</h3>

            <div className="preview-ticket">
              <span className="preview-pill">{form.eventName || 'Event name'}</span>
              <strong className="preview-tagline">{form.tagline || 'Your tagline appears here.'}</strong>
              <div className="preview-row">
                <CalendarDays size={16} aria-hidden="true" />
                <span>{formatDate(form.date, 'short')}</span>
              </div>
              <div className="preview-row">
                <Clock size={16} aria-hidden="true" />
                <span>{formatTimeRange(form)}</span>
              </div>
              <div className="preview-row">
                <MapPin size={16} aria-hidden="true" />
                <span>{venue}</span>
              </div>
              {form.address ? <p className="preview-address">{form.address}</p> : null}
              <div className="preview-perf" aria-hidden="true" />
              <p className="preview-note">{form.passNote || 'Your pass rule appears here.'}</p>
            </div>

            <p className="preview-help">
              Passes you already downloaded keep their old details. New passes and pass image downloads use the latest details.
              QR codes stay valid.
            </p>
            <Link to="/admin/guests" className="text-link">
              Go to guest list <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>

          <div className="preview-card">
            <p className="eyebrow">Admin access</p>
            <h3>Change passcode</h3>
            <p className="preview-help">Enter your current passcode, then a new one. The new passcode works right away. All other signed-in sessions end.</p>
            <div>
              <div className="field">
                <label htmlFor="currentPasscode">Current passcode</label>
                <input id="currentPasscode" type="password" value={passcodeForm.currentPasscode} onChange={updatePasscode('currentPasscode')} autoComplete="current-password" />
              </div>
              <div className="field">
                <label htmlFor="newPasscode">New passcode</label>
                <input id="newPasscode" type="password" value={passcodeForm.newPasscode} onChange={updatePasscode('newPasscode')} autoComplete="new-password" />
                <small className="field-hint">At least 8 characters.</small>
              </div>
              <div className="field">
                <label htmlFor="confirmPasscode">Repeat new passcode</label>
                <input id="confirmPasscode" type="password" value={passcodeForm.confirmPasscode} onChange={updatePasscode('confirmPasscode')} autoComplete="new-password" />
              </div>
              {passcodeError ? (<p className="field-error" role="alert">{passcodeError}</p>) : null}
              <button type="button" className="btn btn-primary" onClick={handleChangePasscode} disabled={passcodeBusy}>
                <KeyRound size={17} aria-hidden="true" />
                {passcodeBusy ? 'Changing…' : 'Change passcode'}
              </button>
            </div>
          </div>

          {MAIL_UI_AVAILABLE ? (
          <div className="preview-card">
            <p className="eyebrow">Email passes</p>
            <h3>Mail passphrase</h3>
            <p className="preview-help">
              A second code, only for sending pass emails. Guests page asks for it before any email goes out.
              {mailStatus ? (
                mailStatus.configured
                  ? ' Mail server settings are present on the server.'
                  : ' Mail server settings are missing. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and MAIL_FROM in your local .env file.'
              ) : null}
            </p>
            <div>
              {mailStatus && mailStatus.hasPassphrase ? (
                <div className="field">
                  <label htmlFor="currentMailPassphrase">Current mail passphrase</label>
                  <input id="currentMailPassphrase" type="password" value={mailForm.currentPassphrase} onChange={updateMail('currentPassphrase')} autoComplete="current-password" />
                </div>
              ) : (
                <p className="preview-help">No mail passphrase yet. Set one now. Your admin sign-in is enough for this first setup.</p>
              )}
              <div className="field">
                <label htmlFor="newMailPassphrase">New mail passphrase</label>
                <input id="newMailPassphrase" type="password" value={mailForm.newPassphrase} onChange={updateMail('newPassphrase')} autoComplete="new-password" />
                <small className="field-hint">At least 8 characters. Different from your admin passcode.</small>
              </div>
              <div className="field">
                <label htmlFor="confirmMailPassphrase">Repeat new mail passphrase</label>
                <input id="confirmMailPassphrase" type="password" value={mailForm.confirmPassphrase} onChange={updateMail('confirmPassphrase')} autoComplete="new-password" />
              </div>
              {mailError ? (<p className="field-error" role="alert">{mailError}</p>) : null}
              <button type="button" className="btn btn-primary" onClick={handleChangeMailPassphrase} disabled={mailBusy}>
                <Mail size={17} aria-hidden="true" />
                {mailBusy ? 'Saving…' : 'Save mail passphrase'}
              </button>
            </div>
          </div>
          ) : null}

          {dangerUnlocked ? (
          <div className="preview-card preview-card-danger">
            <p className="eyebrow">Danger zone</p>
            <h3>Clear the database</h3>
            <p className="preview-help">This removes every guest, every pass, and the whole activity log. Event details stay. This cannot be undone.</p>
            <div>
              <div className="field">
                <label htmlFor="clearPasscode">Admin passcode</label>
                <input id="clearPasscode" type="password" value={clearPasscode} onChange={(event) => { setClearPasscode(event.target.value); if (clearError) setClearError(''); }} autoComplete="current-password" />
              </div>
              {confirmingClear ? (
                <p className="field-error" role="alert">
                  <ShieldAlert size={16} aria-hidden="true" /> Are you sure? Click the red button again to clear everything.
                </p>
              ) : null}
              {clearError ? (<p className="field-error" role="alert">{clearError}</p>) : null}
              <button type="button" className="btn btn-danger" onClick={handleClearDatabase} disabled={clearBusy}>
                <Trash2 size={17} aria-hidden="true" />
                {clearBusy ? 'Clearing…' : confirmingClear ? 'Yes, clear everything' : 'Clear database'}
              </button>
              {confirmingClear ? (
                <button type="button" className="btn btn-ghost" onClick={() => { setConfirmingClear(false); setClearError(''); }}>
                  Cancel
                </button>
              ) : null}
            </div>
          </div>
          ) : null}
        </aside>
      </form>
    </div>
  );
}
