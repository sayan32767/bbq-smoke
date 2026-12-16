import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, Plus, RefreshCw, Users } from 'lucide-react';
import Logo from '../components/Logo.jsx';
import SiteFooter from '../components/SiteFooter.jsx';
import { useToast } from '../components/Toast.jsx';
import { api } from '../lib/api.js';
import { itemVisual } from '../admin/bbqItems.js';

const REQUESTED_KEY = 'bbq_requested_items';

function loadRequestedIds() {
  try {
    const raw = window.localStorage.getItem(REQUESTED_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

export default function OrderPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [requestedIds, setRequestedIds] = useState(loadRequestedIds);
  const { notify } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api('/api/items');
      setItems(data.items || []);
    } catch (err) {
      setError(err.message || 'Could not load the BBQ order list.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'Order · Smoke & Sizzle BBQ';
    window.scrollTo(0, 0);
    load();
  }, [load]);

  async function handleToggleRequest(id) {
    const alreadyRequested = requestedIds.has(id);
    const delta = alreadyRequested ? -1 : 1;
    setBusyId(id);
    try {
      const data = await api(`/api/items/${encodeURIComponent(id)}/request`, {
        method: 'POST',
        body: { delta },
      });
      setItems(data.items || []);
      setRequestedIds((prev) => {
        const next = new Set(prev);
        if (alreadyRequested) next.delete(id);
        else next.add(id);
        try {
          window.localStorage.setItem(REQUESTED_KEY, JSON.stringify([...next]));
        } catch {
          // ignore storage errors
        }
        return next;
      });
    } catch (err) {
      notify(err.message || 'Could not update your request.', 'error');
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
          <p className="eyebrow">BBQ menu &amp; order</p>
          <h1>
            Request what you <em>want on the grill.</em>
          </h1>
          <p>
            Items are sorted by how many guests have requested them. Tap <strong>Order</strong> on anything you want
            to see at the party.
          </p>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '16px' }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={load} disabled={loading}>
            <RefreshCw size={15} aria-hidden="true" />
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>

        {loading && items.length === 0 ? (
          <div className="admin-loading">
            <span className="spinner" aria-label="Loading BBQ items" />
          </div>
        ) : error ? (
          <div className="admin-error-card">
            <h2>Could not load the order list.</h2>
            <p>{error}</p>
            <button type="button" className="btn btn-primary" onClick={load}>
              Try again
            </button>
          </div>
        ) : (
          <div className="bbq-items-grid">
            {items.map((item, index) => {
              const visual = itemVisual(item.id);
              const requested = requestedIds.has(item.id);
              const busy = busyId === item.id;
              return (
                <article className="bbq-item-card" key={item.id}>
                  <div className="bbq-item-art" style={{ background: visual.bg }}>
                    {item.imageUrl ? (
                      <img src={item.imageUrl} alt={item.name} className="bbq-item-photo" />
                    ) : (
                      <span className="bbq-item-emoji" aria-hidden="true">{visual.emoji}</span>
                    )}
                    <span className="bbq-item-rank">#{index + 1}</span>
                  </div>
                  <div className="bbq-item-body">
                    <div className="bbq-item-meta">
                      <span className="bbq-item-cat">{item.category}</span>
                      <span className="bbq-item-unit">per {item.unit}</span>
                    </div>
                    <h3>{item.name}</h3>
                    <div className="bbq-item-vote-row">
                      <span className="bbq-item-votes">
                        <Users size={15} aria-hidden="true" />
                        <strong>{item.votes}</strong> {item.votes === 1 ? 'person' : 'people'}
                      </span>
                      <button
                        type="button"
                        className={`btn btn-sm ${requested ? 'btn-outline' : 'btn-primary'}`}
                        disabled={busy}
                        onClick={() => handleToggleRequest(item.id)}
                      >
                        {requested ? (
                          <>
                            <Check size={14} aria-hidden="true" />
                            Ordered
                          </>
                        ) : (
                          <>
                            <Plus size={14} aria-hidden="true" />
                            Order
                          </>
                        )}
                      </button>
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
