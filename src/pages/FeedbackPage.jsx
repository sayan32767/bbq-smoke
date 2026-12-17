import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, KeyRound, Send, ShieldCheck } from 'lucide-react';
import Logo from '../components/Logo.jsx';
import SiteFooter from '../components/SiteFooter.jsx';
import { api } from '../lib/api.js';

const PASS_KEY = 'bbq_pass_code';

const CATEGORIES = [
  { key: 'overall', label: 'Overall experience', hint: 'How was the event as a whole?' },
  { key: 'food', label: 'Food', hint: 'Taste, variety and amount.' },
  { key: 'service', label: 'Service', hint: 'Staff, speed and help.' },
  { key: 'gaming', label: 'Gaming', hint: 'Slots, PCs and games.' },
  { key: 'songs', label: 'Songs', hint: 'Music requests and playlist.' },
  { key: 'drinks', label: 'Drinks', hint: 'Cold drinks, options and refills.' },
  { key: 'venue', label: 'Venue', hint: 'Space, seating and comfort.' },
];

const RATINGS = [
  { key: 'very_positive', label: 'Very positive' },
  { key: 'positive', label: 'Positive' },
  { key: 'neutral', label: 'Neutral' },
  { key: 'negative', label: 'Negative' },
  { key: 'very_negative', label: 'Very negative' },
];

export default function FeedbackPage() {
  const [passCode, setPassCode] = useState('');
  const [verifiedGuest, setVerifiedGuest] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [passError, setPassError] = useState('');
  const [checkingPass, setCheckingPass] = useState(() => {
    try {
      return Boolean(window.localStorage.getItem(PASS_KEY));
    } catch {
      return false;
    }
  });

  const [ratings, setRatings] = useState({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    document.title = 'Feedback · Smoke & Sizzle BBQ';
    window.scrollTo(0, 0);
  }, []);

  const verifyPass = useCallback(async (rawCode, silent = false) => {
    const code = String(rawCode || '').trim();
    if (!code) {
      if (!silent) setPassError('Enter the pass code from your pass.');
      return null;
    }
    setVerifying(true);
    setPassError('');
    try {
      const data = await api('/api/feedback/verify', { method: 'POST', body: { code } });
      const savedCode = data.passCode || code;
      setVerifiedGuest(data.guest);
      setPassCode(savedCode);
      try {
        window.localStorage.setItem(PASS_KEY, savedCode);
      } catch {
        // ignore
      }
      return data.guest;
    } catch (err) {
      setVerifiedGuest(null);
      const notCheckedOut = err?.data?.code === 'not-checked-out';
      // A valid pass that is not checked out yet is saved for other pages.
      // Save only the pass code, even when the guest pasted a full pass link.
      // Any other failure means the code is not usable, so remove the saved copy.
      try {
        if (notCheckedOut) window.localStorage.setItem(PASS_KEY, err?.data?.passCode || code);
        else window.localStorage.removeItem(PASS_KEY);
      } catch {
        // ignore
      }
      if (!silent || notCheckedOut) setPassError(err.message || 'Could not check this pass.');
      return null;
    } finally {
      setVerifying(false);
      if (silent) setCheckingPass(false);
    }
  }, []);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(PASS_KEY) || '';
      if (saved) verifyPass(saved, true);
      else setCheckingPass(false);
    } catch {
      setCheckingPass(false);
    }
  }, [verifyPass]);

  function useAnotherPass() {
    setVerifiedGuest(null);
    setPassCode('');
    setPassError('');
    try {
      window.localStorage.removeItem(PASS_KEY);
    } catch {
      // ignore
    }
  }

  function choose(category, rating) {
    setRatings((current) => ({ ...current, [category]: rating }));
    if (error) setError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const missing = CATEGORIES.find((c) => !ratings[c.key]);
    if (missing) {
      setError(`Choose a rating for ${missing.label.toLowerCase()}.`);
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await api('/api/feedback', { method: 'POST', body: { code: passCode, ratings } });
      setDone(true);
      window.scrollTo(0, 0);
    } catch (err) {
      setError(err.message || 'Could not send your feedback. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="home room-page feedback-page">
      <div className="feedback-decor" aria-hidden="true">
        <div className="hero-blob hero-blob-one" />
        <div className="hero-blob hero-blob-two" />
      </div>

      <header className="site-nav">
        <div className="container nav-inner">
          <Logo />
          <Link className="btn btn-dark btn-sm" to="/">
            <ArrowLeft size={16} aria-hidden="true" />
            Home
          </Link>
        </div>
      </header>

      <main className="room-main container feedback-main">
        <div className="room-head">
          <p className="eyebrow">Guest feedback</p>
          <h1>
            How was the <em>BBQ?</em>
          </h1>
          <p>
            Tell us what you liked and what we can make better. Pick one answer for each part. It
            takes less than a minute.
          </p>
        </div>

        {done ? (
          <section className="fb-card fb-done" role="status">
            <span className="feedback-done-icon">
              <CheckCircle2 size={40} aria-hidden="true" />
            </span>
            <p className="eyebrow">Feedback sent</p>
            <h2>Thank you{verifiedGuest ? `, ${verifiedGuest.name.split(' ')[0]}` : ''}!</h2>
            <p>Your answers are saved. They help us make the next BBQ better.</p>
            <Link to="/" className="btn btn-primary">
              Back to event
            </Link>
          </section>
        ) : (
          <>
            <section className={`fb-card fb-pass-card${verifiedGuest ? ' fb-pass-card-compact' : ''}`}>
              {checkingPass ? (
                <div className="songs-pass-skeleton" aria-busy="true" aria-label="Checking your pass">
                  <span className="skeleton-bar skeleton-bar-sm" aria-hidden="true" />
                  <div className="songs-pass-skeleton-row" aria-hidden="true">
                    <span className="skeleton-bar skeleton-bar-input" />
                    <span className="skeleton-bar skeleton-bar-btn" />
                  </div>
                  <span className="skeleton-bar skeleton-bar-hint" aria-hidden="true" />
                </div>
              ) : !verifiedGuest ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    verifyPass(passCode, false);
                  }}
                  noValidate
                >
                  <div className="field">
                    <label htmlFor="feedback-pass-code">Check your guest pass first</label>
                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                      <input
                        id="feedback-pass-code"
                        type="text"
                        style={{ flex: '1 1 240px' }}
                        placeholder="Paste your pass code or /pass/... link"
                        value={passCode}
                        onChange={(e) => {
                          setPassCode(e.target.value);
                          if (passError) setPassError('');
                        }}
                        autoComplete="off"
                        spellCheck="false"
                      />
                      <button type="submit" className="btn btn-dark" disabled={verifying}>
                        <KeyRound size={15} aria-hidden="true" />
                        {verifying ? 'Checking…' : 'Check pass'}
                      </button>
                    </div>
                    <small className="field-hint">
                      Enter the pass token from your pass link (not the BBQ-001 pass ID).
                    </small>
                    {passError ? (
                      <p className="field-error" role="alert" style={{ marginTop: '8px' }}>
                        {passError}
                      </p>
                    ) : null}
                  </div>
                </form>
              ) : (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    flexWrap: 'wrap',
                  }}
                >
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontSize: '0.85rem',
                      fontWeight: 700,
                      color: '#1b6535',
                    }}
                  >
                    <ShieldCheck size={16} aria-hidden="true" />
                    Responding as {verifiedGuest.name}
                  </span>
                  <button type="button" className="gaming-text-btn" onClick={useAnotherPass}>
                    Use another pass
                  </button>
                </div>
              )}
            </section>

            {verifiedGuest ? (
              <form className="fb-card fb-form-card" onSubmit={handleSubmit} noValidate>
                <div className="fb-form-head">
                  <h2 className="fb-form-title">Rate each part</h2>
                  <p>All categories are required. Pick one answer for each.</p>
                </div>
                <div className="feedback-list">
                  {CATEGORIES.map((category) => (
                    <div
                      className="feedback-row"
                      key={category.key}
                      role="group"
                      aria-label={category.label}
                    >
                      <div className="feedback-row-head">
                        <strong>{category.label}</strong>
                        <small>{category.hint}</small>
                      </div>
                      <div
                        className="feedback-choices"
                        role="radiogroup"
                        aria-label={category.label}
                      >
                        {RATINGS.map((rating) => {
                          const selected = ratings[category.key] === rating.key;
                          return (
                            <button
                              type="button"
                              key={rating.key}
                              role="radio"
                              aria-checked={selected}
                              className={`feedback-choice feedback-choice-${rating.key} ${selected ? 'is-selected' : ''}`}
                              onClick={() => choose(category.key, rating.key)}
                            >
                              {rating.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                {error ? (
                  <p className="field-error form-alert" role="alert">
                    {error}
                  </p>
                ) : null}

                <div className="feedback-actions">
                  <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
                    <Send size={17} aria-hidden="true" />
                    {submitting ? 'Sending…' : 'Send feedback'}
                  </button>
                </div>
              </form>
            ) : null}
          </>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
