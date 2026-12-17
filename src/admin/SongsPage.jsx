import { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, Music, RefreshCw, Trash2, Users } from 'lucide-react';
import { api } from '../lib/api.js';
import { useToast } from '../components/Toast.jsx';

export default function SongsPage() {
  const [songs, setSongs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const { notify } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api('/api/admin/songs');
      setSongs(data.songs || []);
    } catch (err) {
      notify(err.message || 'Could not load song requests.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    document.title = 'Songs · Entry desk';
    load();
  }, [load]);

  async function handleDelete(song) {
    setBusyId(song.id);
    try {
      const data = await api(`/api/admin/songs/${encodeURIComponent(song.id)}`, { method: 'DELETE' });
      setSongs(data.songs || []);
      notify(`Removed "${song.title}".`, 'info');
    } catch (err) {
      notify(err.message || 'Could not remove song.', 'error');
    } finally {
      setBusyId('');
    }
  }

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <p className="eyebrow">Party playlist</p>
          <h1>Play songs.</h1>
          <p className="admin-page-sub">
            Songs requested by guests, sorted by popularity. Open on YouTube or Spotify to play.
          </p>
        </div>
        <div className="admin-head-actions">
          <button type="button" className="btn btn-outline" onClick={load} disabled={loading}>
            <RefreshCw size={16} aria-hidden="true" />
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </header>

      {loading && songs.length === 0 ? (
        <div className="admin-loading">
          <span className="spinner" aria-label="Loading songs" />
        </div>
      ) : songs.length === 0 ? (
        <div className="admin-card">
          <p className="admin-empty">No song requests yet.</p>
        </div>
      ) : (
        <div className="bbq-items-grid">
          {songs.map((song, index) => {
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
                  <button
                    type="button"
                    className="bbq-item-remove"
                    disabled={busy}
                    onClick={() => handleDelete(song)}
                    aria-label={`Remove ${song.title}`}
                    title="Remove song"
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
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
                  <div className="bbq-item-vote-row" style={{ flexWrap: 'wrap', gap: '8px' }}>
                    <span className="bbq-item-votes">
                      <Users size={15} aria-hidden="true" />
                      <strong>{song.requests}</strong> {song.requests === 1 ? 'request' : 'requests'}
                    </span>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {song.youtubeUrl ? (
                        <a
                          href={song.youtubeUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-outline btn-sm"
                          style={{ borderRadius: '999px' }}
                        >
                          Play on YouTube
                          <ArrowUpRight size={14} aria-hidden="true" />
                        </a>
                      ) : null}
                      {song.spotifyUrl ? (
                        <a
                          href={song.spotifyUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-primary btn-sm"
                          style={{ borderRadius: '999px' }}
                        >
                          Play on Spotify
                          <ArrowUpRight size={14} aria-hidden="true" />
                        </a>
                      ) : null}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
