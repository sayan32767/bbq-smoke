import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, ShoppingBasket, Trash2 } from 'lucide-react';
import { api } from '../lib/api.js';
import { useToast } from '../components/Toast.jsx';
import { itemVisual } from './bbqItems.js';

export default function ItemsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const [editingId, setEditingId] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('BBQ');
  const [unit, setUnit] = useState('pack');
  const [imageUrl, setImageUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const { notify } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api('/api/admin/items');
      setItems(data.items || []);
    } catch (err) {
      setError(err.message || 'Could not load BBQ items.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'Items · Entry desk';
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

  function startEdit(item) {
    setEditingId(item.id);
    setName(item.name);
    setCategory(item.category || 'BBQ');
    setUnit(item.unit || 'unit');
    setImageUrl(item.imageUrl || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function cancelEdit() {
    setEditingId('');
    setName('');
    setCategory('BBQ');
    setUnit('pack');
    setImageUrl('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!name.trim()) {
      notify('Enter an item name.', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        category: category.trim(),
        unit: unit.trim(),
        imageUrl: imageUrl.trim(),
      };
      const data = editingId
        ? await api(`/api/admin/items/${encodeURIComponent(editingId)}`, { method: 'PATCH', body: payload })
        : await api('/api/admin/items', { method: 'POST', body: payload });
      setItems(data.items || []);
      notify(editingId ? 'Item updated.' : 'Item added.', 'success');
      cancelEdit();
    } catch (err) {
      notify(err.message || 'Could not save item.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item) {
    setBusyId(item.id);
    try {
      const data = await api(`/api/admin/items/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
      setItems(data.items || []);
      notify(`Removed ${item.name}.`, 'info');
    } catch (err) {
      notify(err.message || 'Could not remove item.', 'error');
    } finally {
      setBusyId('');
    }
  }

  if (loading && items.length === 0) {
    return (
      <div className="admin-page">
        <div className="admin-loading">
          <span className="spinner" aria-label="Loading items" />
        </div>
      </div>
    );
  }

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <p className="eyebrow">BBQ catalog</p>
          <h1>Items.</h1>
          <p className="admin-page-sub">
            Add, edit, or remove BBQ items. Guests can request items on the public Order page.
          </p>
        </div>
      </header>

      <section className="admin-card bbq-add-card">
        <h2>{editingId ? 'Edit item' : 'Add an item'}</h2>
        <form onSubmit={handleSubmit} className="bbq-add-form">
          <div className="field">
            <label htmlFor="item-name">Item name</label>
            <input
              id="item-name"
              type="text"
              placeholder="e.g. Pork Ribs"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="item-cat">Category</label>
            <input
              id="item-cat"
              type="text"
              placeholder="Protein / Grill / Drinks"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="item-unit">Unit</label>
            <input
              id="item-unit"
              type="text"
              placeholder="kg / pack / bottle"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="item-photo">Photo URL or upload</label>
            <div className="bbq-photo-inputs">
              <input
                id="item-photo"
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
              {saving ? 'Saving…' : editingId ? 'Save' : 'Add item'}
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
          <h2>Could not load items.</h2>
          <p>{error}</p>
          <button type="button" className="btn btn-primary" onClick={load}>
            Try again
          </button>
        </div>
      ) : (
        <div className="bbq-items-grid">
          {items.map((item) => {
            const visual = itemVisual(item.id);
            const busy = busyId === item.id;
            return (
              <article className="bbq-item-card" key={item.id}>
                <div className="bbq-item-art" style={{ background: visual.bg }}>
                  {item.imageUrl ? (
                    <img src={item.imageUrl} alt={item.name} className="bbq-item-photo" />
                  ) : (
                    <span className="bbq-item-emoji" aria-hidden="true">{visual.emoji}</span>
                  )}
                  <button
                    type="button"
                    className="bbq-item-remove"
                    disabled={busy}
                    onClick={() => handleDelete(item)}
                    aria-label={`Remove ${item.name}`}
                    title="Remove item"
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
                <div className="bbq-item-body">
                  <div className="bbq-item-meta">
                    <span className="bbq-item-cat">{item.category}</span>
                    <span className="bbq-item-unit">per {item.unit}</span>
                  </div>
                  <h3>{item.name}</h3>
                  <div className="bbq-item-vote-row">
                    <span className="bbq-item-votes">
                      <ShoppingBasket size={15} aria-hidden="true" />
                      <strong>{item.votes}</strong> {item.votes === 1 ? 'request' : 'requests'}
                    </span>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={busy}
                      onClick={() => startEdit(item)}
                      aria-label={`Edit ${item.name}`}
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
