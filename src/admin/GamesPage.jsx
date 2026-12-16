import { useCallback, useEffect, useState } from 'react';
import { Gamepad2, Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '../lib/api.js';
import { useToast } from '../components/Toast.jsx';
import fcPoster from '../assets/games/ea-fc-26.jpg';
import valorantPoster from '../assets/games/valorant.jpg';

const BUNDLED_THUMBS = {
  'ea-fc-26': fcPoster,
  valorant: valorantPoster,
};

export default function GamesPage() {
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const [editingId, setEditingId] = useState('');
  const [title, setTitle] = useState('');
  const [tag, setTag] = useState('Action');
  const [imageUrl, setImageUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const { notify } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api('/api/admin/games');
      setGames(data.games || []);
    } catch (err) {
      setError(err.message || 'Could not load games.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'Games · Entry desk';
    load();
  }, [load]);

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 450000) {
      notify('Please choose an image under 450 KB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setImageUrl(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function startEdit(game) {
    setEditingId(game.id);
    setTitle(game.title);
    setTag(game.tag || 'Game');
    setImageUrl(game.imageUrl || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function cancelEdit() {
    setEditingId('');
    setTitle('');
    setTag('Action');
    setImageUrl('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!title.trim()) {
      notify('Enter a game name.', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        tag: tag.trim(),
        imageUrl: imageUrl.trim(),
      };
      const data = editingId
        ? await api(`/api/admin/games/${encodeURIComponent(editingId)}`, { method: 'PATCH', body: payload })
        : await api('/api/admin/games', { method: 'POST', body: payload });
      setGames(data.games || []);
      notify(editingId ? 'Game updated.' : 'Game added.', 'success');
      cancelEdit();
    } catch (err) {
      notify(err.message || 'Could not save game.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(game) {
    setBusyId(game.id);
    try {
      const data = await api(`/api/admin/games/${encodeURIComponent(game.id)}`, { method: 'DELETE' });
      setGames(data.games || []);
      notify(`Removed ${game.title}.`, 'info');
    } catch (err) {
      notify(err.message || 'Could not remove game.', 'error');
    } finally {
      setBusyId('');
    }
  }

  if (loading && games.length === 0) {
    return (
      <div className="admin-page">
        <div className="admin-loading">
          <span className="spinner" aria-label="Loading games" />
        </div>
      </div>
    );
  }

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <p className="eyebrow">Gaming PC</p>
          <h1>Games.</h1>
          <p className="admin-page-sub">
            Add, edit, or remove games available for booking on the public Gaming slots page.
          </p>
        </div>
      </header>

      <section className="admin-card bbq-add-card">
        <h2>{editingId ? 'Edit game' : 'Add a game'}</h2>
        <form onSubmit={handleSubmit} className="bbq-add-form">
          <div className="field">
            <label htmlFor="game-title">Game name</label>
            <input
              id="game-title"
              type="text"
              placeholder="e.g. Forza Horizon 5"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="game-tag">Genre / tag</label>
            <input
              id="game-tag"
              type="text"
              placeholder="Racing / Fighting / Shooter"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
            />
          </div>
          <div className="field" style={{ gridColumn: 'span 2' }}>
            <label htmlFor="game-photo">Thumbnail URL or upload</label>
            <div className="bbq-photo-inputs">
              <input
                id="game-photo"
                type="text"
                placeholder="https://... (optional)"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
              />
              <label className="btn btn-outline btn-sm bbq-upload-btn">
                Upload
                <input type="file" accept="image/*" onChange={handleFileChange} hidden />
              </label>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Plus size={16} aria-hidden="true" />
              {saving ? 'Saving…' : editingId ? 'Save' : 'Add game'}
            </button>
            {editingId ? (
              <button type="button" className="btn btn-outline" onClick={cancelEdit}>
                Cancel
              </button>
            ) : null}
          </div>
        </form>
      </section>

      {error ? (
        <div className="admin-error-card">
          <h2>Could not load games.</h2>
          <p>{error}</p>
          <button type="button" className="btn btn-primary" onClick={load}>
            Try again
          </button>
        </div>
      ) : (
        <div className="bbq-items-grid">
          {games.map((game) => {
            const thumb = game.imageUrl || BUNDLED_THUMBS[game.id] || '';
            const busy = busyId === game.id;
            return (
              <article className="bbq-item-card" key={game.id}>
                <div className="bbq-item-art" style={{ background: game.bg || 'linear-gradient(160deg, #1c1c24, #3d556e)' }}>
                  {thumb ? (
                    <img src={thumb} alt={game.title} className="bbq-item-photo" />
                  ) : (
                    <Gamepad2 size={42} color="#fff" aria-hidden="true" />
                  )}
                  <button
                    type="button"
                    className="bbq-item-remove"
                    disabled={busy}
                    onClick={() => handleDelete(game)}
                    aria-label={`Remove ${game.title}`}
                    title="Remove game"
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
                <div className="bbq-item-body">
                  <div className="bbq-item-meta">
                    <span className="bbq-item-cat">{game.tag}</span>
                  </div>
                  <h3>{game.title}</h3>
                  <div className="bbq-item-vote-row">
                    <span className="bbq-item-votes" />
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={busy}
                      onClick={() => startEdit(game)}
                      aria-label={`Edit ${game.title}`}
                    >
                      <Pencil size={14} aria-hidden="true" />
                      Edit
                    </button>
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
