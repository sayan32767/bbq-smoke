import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, KeyRound, Music, Plus, RefreshCw, ShieldCheck, Users } from 'lucide-react';
import Logo from '../components/Logo.jsx';
import SiteFooter from '../components/SiteFooter.jsx';
import { useToast } from '../components/Toast.jsx';
import { api } from '../lib/api.js';

const PASS_KEY = 'bbq_pass_code';

function isValidMusicLink(raw) {
  try {
    const u = new URL(String(raw || '').trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const host = u.hostname.toLowerCase();
    return (
      host === 'youtu.be' ||
      host === 'www.youtube.com' ||
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'open.spotify.com'
    );
  } catch {
    return false;
  }
}

export default function SongsPage() {
  const [songs, setSongs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [urlInput, setUrlInput] = useState('');
  const [urlError, setUrlError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [passCode, setPassCode] = useState('');
  const [verifiedGuest, setVerifiedGuest] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [checkingPass, setCheckingPass] = useState(() => {
    try {
      return Boolean(window.localStorage.getItem(PASS_KEY));
    } catch {
      return false;
    }
  });
  const [passError, setPassError] = useState('');
  const { notify } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api('/api/songs');
      setSongs(data.songs || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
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
      const data = await api('/api/gaming/verify', { method: 'POST', body: { code } });
      // Save only the pass code, even when the guest pasted a full pass link.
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
      if (!silent) setPassError(err.message || 'Could not check this pass.');
      if (silent) {
        try {
          window.localStorage.removeItem(PASS_KEY);
        } catch {
          // ignore
        }
      }
      return null;
    } finally {
      setVerifying(false);
      if (silent) setCheckingPass(false);
    }
  }, []);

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

  useEffect(() => {
    document.title = 'Request a song · Smoke & Sizzle BBQ';
    window.scrollTo(0, 0);
    load();
    try {
      const saved = window.localStorage.getItem(PASS_KEY) || '';
      if (saved) verifyPass(saved, true);
      else setCheckingPass(false);
    } catch {
      setCheckingPass(false);
    }
  }, [load, verifyPass]);

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!isValidMusicLink(trimmed)) {
      setUrlError('Please paste a valid YouTube or Spotify link.');
      return;
    }
    setUrlError('');
    setSubmitting(true);
    try {
      const data = await api('/api/songs', { method: 'POST', body: { url: trimmed, code: passCode } });
      setSongs(data.songs || []);
      setUrlInput('');
      if (data.song?.alreadyRequested) {
        notify(`You already requested "${data.song.title}".`, 'info');
      } else {
        notify(`Added "${data.song?.title || 'song'}" to the queue.`, 'success');
      }
    } catch (err) {
      setUrlError(err.message || 'Please paste a valid YouTube or Spotify link.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleVote(song) {
    const already = Boolean(verifiedGuest && song.requestedBy?.includes(verifiedGuest.name));
    setBusyId(song.id);
    try {
      const data = await api(`/api/songs/${encodeURIComponent(song.id)}/vote`, {
        method: 'POST',
        body: { delta: already ? -1 : 1, code: passCode },
      });
      setSongs(data.songs || []);
    } catch (err) {
      notify(err.message || 'Could not update request.', 'error');
    } finally {
      setBusyId('');
    }
  }

  return (
    <div className="home room-page">
      <header className="site-nav">
        <div className="container nav-inner">
          <Logo />
          <Link className="btn btn-dark btn-sm" to="/">
            <ArrowLeft size={16} aria-hidden="true" />
            Home
          </Link>
        </div>
      </header>

      <main className="room-main container">
        <div className="room-head">
          <p className="eyebrow">Party playlist</p>
          <h1>
            Request a <em>song.</em>
          </h1>
          <p>
            Paste a YouTube or Spotify link below to add it to the BBQ playlist. Duplicate songs are merged automatically.
          </p>
        </div>

        <section className="admin-card songs-pass-card" style={{ marginBottom: '24px', paddingBlock: '22px' }}>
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
                <label htmlFor="song-pass-code">Check your guest pass first</label>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <input
                    id="song-pass-code"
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
            <form onSubmit={handleSubmit} noValidate>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '12px', flexWrap: 'wrap' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', fontWeight: 700, color: '#1b6535' }}>
                  <ShieldCheck size={16} aria-hidden="true" />
                  Requesting as {verifiedGuest.name}
                </span>
                <button type="button" className="gaming-text-btn" onClick={useAnotherPass}>
                  Use another pass
                </button>
              </div>
              <div className="field">
                <label htmlFor="song-url">YouTube or Spotify link</label>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <input
                    id="song-url"
                    type="url"
                    style={{ flex: '1 1 260px' }}
                    placeholder="https://open.spotify.com/track/... or https://youtu.be/..."
                    value={urlInput}
                    onChange={(e) => {
                      setUrlInput(e.target.value);
                      if (urlError) setUrlError('');
                    }}
                  />
                  <button type="submit" className="btn btn-primary" disabled={submitting}>
                    <Plus size={16} aria-hidden="true" />
                    {submitting ? 'Adding…' : 'Request song'}
                  </button>
                </div>
                {urlError ? (
                  <p className="field-error" role="alert" style={{ marginTop: '8px' }}>
                    {urlError}
                  </p>
                ) : null}
              </div>
            </form>
          )}
        </section>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Requested songs ({songs.length})</h2>
          <button type="button" className="btn btn-outline btn-sm" onClick={load} disabled={loading}>
            <RefreshCw size={15} aria-hidden="true" />
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>

        {songs.length === 0 && !loading ? (
          <div className="admin-card songs-empty-card">
            <p className="admin-empty">No songs requested yet. Paste a link above to start the queue!</p>
          </div>
        ) : (
          <div className="bbq-items-grid">
            {songs.map((song, index) => {
              const voted = Boolean(verifiedGuest && song.requestedBy?.includes(verifiedGuest.name));
              const busy = busyId === song.id;
              return (
                <article className="bbq-item-card" key={song.id}>
                  <div className="bbq-item-art" style={{ background: 'linear-gradient(135deg, #1e2b24, #334a3e)' }}>
                    {song.thumbnailUrl ? (
                      <img src={song.thumbnailUrl} alt={song.title} className="bbq-item-photo" />
                    ) : (
                      <Music size={38} color="#fff" aria-hidden="true" />
                    )}
                    <span className="bbq-item-rank">#{index + 1}</span>
                  </div>
                  <div className="bbq-item-body">
                    {song.artist ? (
                      <div className="bbq-item-meta">
                        <span className="bbq-item-cat">{song.artist}</span>
                      </div>
                    ) : null}
                    <h3>{song.title}</h3>
                    {song.requestedBy?.length > 0 ? (
                      <small style={{ color: '#6b6454', fontSize: '0.78rem' }}>
                        Requested by: {song.requestedBy.join(', ')}
                      </small>
                    ) : null}
                    <div className="bbq-item-vote-row">
                      <span className="bbq-item-votes">
                        <Users size={15} aria-hidden="true" />
                        <strong>{song.requests}</strong> {song.requests === 1 ? 'request' : 'requests'}
                      </span>
                      {verifiedGuest ? (
                        <button
                          type="button"
                          className={`btn btn-sm ${voted ? 'btn-outline' : 'btn-primary'}`}
                          disabled={busy}
                          onClick={() => handleToggleVote(song)}
                        >
                          {voted ? (
                            <>
                              <Check size={14} aria-hidden="true" />
                              Requested
                            </>
                          ) : (
                            <>
                              <Plus size={14} aria-hidden="true" />
                              Request +1
                            </>
                          )}
                        </button>
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
