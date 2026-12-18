import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, Minus, Plus, RefreshCw, Users } from 'lucide-react';
import SiteHeader from '../components/SiteHeader.jsx';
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
  const [loadingMine, setLoadingMine] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [requestedIds, setRequestedIds] = useState(loadRequestedIds);
  const [passCode, setPassCode] = useState('');
  const [verifiedGuest, setVerifiedGuest] = useState(null);
  const [myRequests, setMyRequests] = useState([]);
  const [buyItemId, setBuyItemId] = useState('');
  const [buyQty, setBuyQty] = useState(1);
  const [buyAmount, setBuyAmount] = useState('');
  const [buyNote, setBuyNote] = useState('');
  const [submittingBuy, setSubmittingBuy] = useState(false);
  const [activeTab, setActiveTab] = useState('order');
  const { notify } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api('/api/items');
      const list = data.items || [];
      setItems(list);
      if (list.length > 0) setBuyItemId((prev) => prev || list[0].id);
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
    try {
      const saved = window.localStorage.getItem('bbq_pass_code') || '';
      if (saved) {
        setPassCode(saved);
        api('/api/payment-requests/mine', { method: 'POST', body: { code: saved } })
          .then((data) => {
            setVerifiedGuest(data.guest);
            setMyRequests(data.requests || []);
          })
          .catch(() => {
            setVerifiedGuest(null);
          })
          .finally(() => setLoadingMine(false));
      } else {
        setLoadingMine(false);
      }
    } catch {
      setLoadingMine(false);
    }
  }, [load]);

  async function handleBuySubmit(e) {
    e.preventDefault();
    if (!passCode || !verifiedGuest) return;
    const numAmount = Number(buyAmount);
    if (!buyItemId) {
      notify('Choose an item.', 'error');
      return;
    }
    if (!Number.isFinite(numAmount) || numAmount < 0 || buyAmount === '') {
      notify('Enter a valid amount.', 'error');
      return;
    }
    setSubmittingBuy(true);
    try {
      const data = await api('/api/payment-requests', {
        method: 'POST',
        body: { code: passCode, itemId: buyItemId, quantity: buyQty, amount: numAmount, note: buyNote },
      });
      setMyRequests(data.requests || []);
      setBuyQty(1);
      setBuyAmount('');
      setBuyNote('');
      notify('Submitted for host approval.', 'success');
    } catch (err) {
      notify(err.message || 'Could not submit purchase.', 'error');
    } finally {
      setSubmittingBuy(false);
    }
  }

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

  // Wait for both the item list and the saved-pass request, so the tabs and cards appear together.
  // Keep the spinner on until the item list and the saved-pass request both settle.
  const showSpinner = loadingMine || (loading && items.length === 0);

  return (
    <div className="home room-page">
      <SiteHeader />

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

        {verifiedGuest && !showSpinner && !error ? (
          <div className="filter-pills" role="tablist" aria-label="Order sections" style={{ marginBottom: '18px' }}>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'order'}
              className={`filter-pill ${activeTab === 'order' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('order')}
            >
              Order items
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'bought'}
              className={`filter-pill ${activeTab === 'bought' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('bought')}
            >
              Log what you bought
              {myRequests.length > 0 ? <span>{myRequests.length}</span> : null}
            </button>
          </div>
        ) : null}

        {activeTab === 'order' ? (
          <>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '16px' }}>
              <button type="button" className="btn btn-outline btn-sm" onClick={load} disabled={loading}>
                <RefreshCw size={15} aria-hidden="true" />
                {loading ? 'Refreshing…' : 'Refresh'}
              </button>
            </div>

            {showSpinner ? (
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
          </>
        ) : null}

        {activeTab === 'bought' && verifiedGuest && items.length > 0 ? (
          <section className="admin-card" style={{ paddingBlock: '28px' }} aria-label="Log what you bought">
            <p className="eyebrow" style={{ marginBottom: '6px' }}>Bought something? · {verifiedGuest.name}</p>
            <h2 style={{ margin: '0 0 22px' }}>Log what you bought</h2>
            <form onSubmit={handleBuySubmit} className="payments-form">
              <div className="field">
                <label>Select item</label>
                <div className="pay-item-grid">
                  {items.map((item) => {
                    const visual = itemVisual(item.id);
                    const selected = buyItemId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`pay-item-chip ${selected ? 'is-selected' : ''}`}
                        onClick={() => setBuyItemId(item.id)}
                      >
                        <span className="pay-item-emoji" style={{ background: visual.bg }} aria-hidden="true">
                          {item.imageUrl ? (
                            <img src={item.imageUrl} alt="" className="pay-item-thumb" />
                          ) : (
                            visual.emoji
                          )}
                        </span>
                        <span>{item.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="payments-row">
                <div className="field">
                  <label>Quantity</label>
                  <div className="qty-stepper">
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => setBuyQty((q) => Math.max(1, q - 1))}
                      aria-label="Decrease quantity"
                    >
                      <Minus size={14} aria-hidden="true" />
                    </button>
                    <span className="qty-value">{buyQty}</span>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => setBuyQty((q) => Math.min(999, q + 1))}
                      aria-label="Increase quantity"
                    >
                      <Plus size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="guest-buy-amount">Total amount paid (₹)</label>
                  <input
                    id="guest-buy-amount"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0"
                    value={buyAmount}
                    onChange={(e) => setBuyAmount(e.target.value)}
                    required
                  />
                  <small className="field-hint">Enter the full amount paid for all units (not the per-pack price).</small>
                </div>
              </div>

              <div className="field">
                <label htmlFor="guest-buy-note">Note (optional)</label>
                <input
                  id="guest-buy-note"
                  type="text"
                  placeholder="e.g. Bought from local market"
                  value={buyNote}
                  onChange={(e) => setBuyNote(e.target.value)}
                />
              </div>

              <button type="submit" className="btn btn-primary" disabled={submittingBuy}>
                {submittingBuy ? 'Submitting…' : 'Submit for approval'}
              </button>
            </form>

            {myRequests.length > 0 ? (
              <div style={{ marginTop: '22px' }}>
                <h3 style={{ margin: '0 0 10px', fontSize: '0.95rem' }}>Your submitted purchases</h3>
                <ul className="split-list">
                  {myRequests.map((r) => (
                    <li className="split-row" key={r.id}>
                      <div>
                        <strong>
                          {r.quantity}× {r.itemName} · ₹{r.amount}
                        </strong>
                        {r.note ? <small>{r.note}</small> : null}
                      </div>
                      <span
                        className={`split-badge ${
                          r.status === 'approved' ? 'is-plus' : r.status === 'rejected' ? 'is-minus' : ''
                        }`}
                      >
                        {r.status === 'approved' ? 'Approved' : r.status === 'rejected' ? 'Rejected' : 'Pending'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
        ) : null}
      </main>

      <SiteFooter />
    </div>
  );
}
