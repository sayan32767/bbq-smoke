import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, KeyRound, ScanLine, ShieldCheck, Ticket } from 'lucide-react';
import Logo from '../components/Logo.jsx';
import { useAuth } from '../auth.jsx';
import crewImage from '../assets/bbq-crew.webp';

export default function LoginPage() {
  const { admin, loading, login } = useAuth();
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from || '/admin';

  useEffect(() => {
    document.title = 'Staff login · Smoke & Sizzle';
  }, []);

  if (!loading && admin) return <Navigate to="/admin" replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    if (!passcode.trim()) {
      setError('Enter the admin passcode.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await login(passcode);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message || 'Could not sign in.');
      setSubmitting(false);
    }
  }

  return (
    <div className="login-page">
      <section className="login-poster" style={{ '--poster-image': `url(${crewImage})` }}>
        <div className="login-poster-inner">
          <Logo light />
          <div className="login-poster-copy">
            <p className="eyebrow eyebrow-gold">The entry desk · Staff only</p>
            <h1>
              Great barbecue.
              <br />
              <em>Strictly by the pass.</em>
            </h1>
            <p>Manage the guest list and scan passes at the gate.</p>
          </div>
          <ul className="login-points">
            <li>
              <span>
                <Ticket size={18} aria-hidden="true" />
              </span>
              <div>
                <strong>Personal passes</strong>
                <small>One unique QR pass per invited guest.</small>
              </div>
            </li>
            <li>
              <span>
                <ScanLine size={18} aria-hidden="true" />
              </span>
              <div>
                <strong>Scan at the gate</strong>
                <small>Valid passes enter once. Used, revoked or unknown passes are turned away.</small>
              </div>
            </li>
            <li>
              <span>
                <ShieldCheck size={18} aria-hidden="true" />
              </span>
              <div>
                <strong>Live attendance</strong>
                <small>See who has arrived and who is still on the way.</small>
              </div>
            </li>
          </ul>
        </div>
      </section>

      <section className="login-panel">
        <div className="login-form-wrap">
          <div className="login-mobile-brand">
            <Logo />
          </div>
          <span className="login-lock">
            <KeyRound size={24} aria-hidden="true" />
          </span>
          <p className="eyebrow">Staff only</p>
          <h2>Welcome back.</h2>
          <p className="login-sub">Enter the admin passcode to manage guests and scan passes.</p>

          <form className="login-form" onSubmit={handleSubmit} noValidate>
            <label htmlFor="admin-passcode">Admin passcode</label>
            <div className="password-field">
              <input
                id="admin-passcode"
                type={showPasscode ? 'text' : 'password'}
                value={passcode}
                onChange={(event) => {
                  setPasscode(event.target.value);
                  if (error) setError('');
                }}
                placeholder="Enter your passcode"
                autoComplete="current-password"
                autoFocus
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'login-error' : undefined}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPasscode((value) => !value)}
                aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
              >
                {showPasscode ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {error ? (
              <p className="field-error" id="login-error" role="alert">
                {error}
              </p>
            ) : null}
            <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={submitting}>
              {submitting ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <Link to="/" className="text-link text-link-muted login-back">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to the event page
          </Link>
        </div>
      </section>
    </div>
  );
}
