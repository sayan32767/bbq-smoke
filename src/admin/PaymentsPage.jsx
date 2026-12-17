import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, Minus, Pencil, Plus, Trash2, Users, Wallet, X } from 'lucide-react';
import { api, copyText, formatDateTime } from '../lib/api.js';
import { useToast } from '../components/Toast.jsx';
import { itemVisual } from './bbqItems.js';

function formatMoney(value) {
  return `₹${Number(value || 0).toFixed(2).replace(/\.00$/, '')}`;
}

export default function PaymentsPage() {
  const [payments, setPayments] = useState([]);
  const [paymentRequests, setPaymentRequests] = useState([]);
  const [guests, setGuests] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editingId, setEditingId] = useState('');
  const [guestId, setGuestId] = useState('');
  const [itemId, setItemId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [copiedSplit, setCopiedSplit] = useState(false);
  const { notify } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api('/api/admin/payments');
      setPayments(data.payments || []);
      setPaymentRequests(data.paymentRequests || []);
      setGuests(data.guests || []);
      setItems(data.items || []);
      if (!guestId && data.guests?.length) setGuestId(data.guests[0].id);
      if (!itemId && data.items?.length) setItemId(data.items[0].id);
    } catch (err) {
      setError(err.message || 'Could not load payments.');
    } finally {
      setLoading(false);
    }
  }, [guestId, itemId]);

  useEffect(() => {
    document.title = 'Payments · Entry desk';
    load();
  }, [load]);

  const summary = useMemo(() => {
    const totalSpent = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const guestCount = guests.length;
    const perGuestShare = guestCount > 0 ? totalSpent / guestCount : 0;

    const spentByGuest = new Map();
    for (const g of guests) {
      spentByGuest.set(g.id, { id: g.id, name: g.name, spent: 0 });
    }
    for (const p of payments) {
      const prev = spentByGuest.get(p.guestId) || { id: p.guestId, name: p.guestName, spent: 0 };
      prev.spent += Number(p.amount || 0);
      spentByGuest.set(p.guestId, prev);
    }

    const breakdown = Array.from(spentByGuest.values()).map((entry) => ({
      ...entry,
      balance: entry.spent - perGuestShare,
    }));
    breakdown.sort((a, b) => b.spent - a.spent || a.name.localeCompare(b.name));

    return { totalSpent, guestCount, perGuestShare, breakdown };
  }, [payments, guests]);

  function startEdit(p) {
    setEditingId(p.id);
    setGuestId(p.guestId);
    setItemId(p.itemId);
    setQuantity(p.quantity);
    setAmount(String(p.amount));
    setNote(p.note || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function cancelEdit() {
    setEditingId('');
    setQuantity(1);
    setAmount('');
    setNote('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!guestId) {
      notify('Add or select a guest first.', 'error');
      return;
    }
    if (!itemId) {
      notify('Select an item.', 'error');
      return;
    }
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount < 0 || amount === '') {
      notify('Enter a valid amount.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const payload = { guestId, itemId, quantity, amount: numAmount, note };
      const data = editingId
        ? await api(`/api/admin/payments/${encodeURIComponent(editingId)}`, { method: 'PATCH', body: payload })
        : await api('/api/admin/payments', { method: 'POST', body: payload });
      setPayments(data.payments || []);
      notify(editingId ? 'Purchase updated.' : 'Purchase logged.', 'success');
      cancelEdit();
    } catch (err) {
      notify(err.message || 'Could not save purchase.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopySplit() {
    const lines = [
      'Smoke & Sizzle BBQ — Expense Split',
      `Total spent: ${formatMoney(summary.totalSpent)}`,
      `Per guest (${summary.guestCount}): ${formatMoney(summary.perGuestShare)}`,
      '',
      ...summary.breakdown.map((entry) => {
        const net =
          entry.balance >= 0
            ? `Gets ${formatMoney(entry.balance)}`
            : `Owes ${formatMoney(Math.abs(entry.balance))}`;
        return `- ${entry.name}: Paid ${formatMoney(entry.spent)} (${net})`;
      }),
    ];
    try {
      await copyText(lines.join('\n'));
      setCopiedSplit(true);
      notify('Split summary copied.', 'success');
      window.setTimeout(() => setCopiedSplit(false), 2000);
    } catch {
      notify('Could not copy automatically.', 'error');
    }
  }

  async function handleReviewRequest(id, action) {
    try {
      const data = await api(`/api/admin/payment-requests/${encodeURIComponent(id)}/${action}`, { method: 'POST' });
      if (Array.isArray(data.payments)) setPayments(data.payments);
      setPaymentRequests(data.paymentRequests || []);
      notify(action === 'approve' ? 'Purchase approved and added to split.' : 'Purchase rejected.', 'info');
    } catch (err) {
      notify(err.message || 'Could not update request.', 'error');
    }
  }

  async function handleDelete(id) {
    try {
      const data = await api(`/api/admin/payments/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setPayments(data.payments || []);
      notify('Purchase removed.', 'info');
    } catch (err) {
      notify(err.message || 'Could not remove purchase.', 'error');
    }
  }

  if (loading && payments.length === 0 && guests.length === 0) {
    return (
      <div className="admin-page">
        <div className="admin-loading">
          <span className="spinner" aria-label="Loading payments" />
        </div>
      </div>
    );
  }

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <p className="eyebrow">Expenses &amp; split</p>
          <h1>Payments.</h1>
          <p className="admin-page-sub">
            Log who bought what, track total spend per person, and split the bill equally across all active guests.
          </p>
        </div>
      </header>

      {error ? (
        <div className="admin-error-card">
          <h2>Could not load payments.</h2>
          <p>{error}</p>
          <button type="button" className="btn btn-primary" onClick={load}>
            Try again
          </button>
        </div>
      ) : (
        <>
          <section className="stat-grid" aria-label="Expense summary">
            <article className="stat-card">
              <span className="stat-icon stat-icon-forest">
                <Wallet size={20} aria-hidden="true" />
              </span>
              <div>
                <span className="stat-label">Total spent</span>
                <strong className="stat-value">{formatMoney(summary.totalSpent)}</strong>
              </div>
            </article>
            <article className="stat-card">
              <span className="stat-icon stat-icon-amber">
                <Users size={20} aria-hidden="true" />
              </span>
              <div>
                <span className="stat-label">Split per guest ({summary.guestCount})</span>
                <strong className="stat-value">{formatMoney(summary.perGuestShare)}</strong>
              </div>
            </article>
          </section>

          {paymentRequests.some((r) => r.status === 'pending') ? (
            <section className="admin-card" style={{ marginBottom: '24px', paddingBlock: '24px' }}>
              <h2 style={{ margin: '0 0 16px' }}>Pending approvals</h2>
              <ul className="split-list">
                {paymentRequests
                  .filter((r) => r.status === 'pending')
                  .map((r) => (
                    <li className="split-row" key={r.id}>
                      <div>
                        <strong>
                          {r.guestName} · {r.quantity}× {r.itemName} ({formatMoney(r.amount)})
                        </strong>
                        <small>
                          {formatDateTime(r.createdAt)}
                          {r.note ? ` · ${r.note}` : ''}
                        </small>
                      </div>
                      <div className="pay-log-right">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => handleReviewRequest(r.id, 'approve')}
                        >
                          <Check size={14} aria-hidden="true" />
                          Approve
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => handleReviewRequest(r.id, 'reject')}
                        >
                          <X size={14} aria-hidden="true" />
                          Reject
                        </button>
                      </div>
                    </li>
                  ))}
              </ul>
            </section>
          ) : null}

          <div className="payments-layout">
            <section className="admin-card payments-form-card">
              <h2>{editingId ? 'Edit purchase' : 'Log a purchase'}</h2>
              <form onSubmit={handleSubmit} className="payments-form">
                <div className="field">
                  <label>Who bought it?</label>
                  {guests.length === 0 ? (
                    <p className="admin-empty">No active guests yet</p>
                  ) : (
                    <div className="pay-guest-grid" role="group" aria-label="Select guest">
                      {guests.map((g) => {
                        const selected = guestId === g.id;
                        const initials = String(g.name || '?')
                          .split(/\s+/)
                          .filter(Boolean)
                          .slice(0, 2)
                          .map((part) => part[0].toUpperCase())
                          .join('');
                        return (
                          <button
                            key={g.id}
                            type="button"
                            className={`pay-guest-chip ${selected ? 'is-selected' : ''}`}
                            onClick={() => setGuestId(g.id)}
                          >
                            <span className="pay-guest-avatar" aria-hidden="true">
                              {initials}
                            </span>
                            <span>{g.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="field">
                  <label>Select item</label>
                  <div className="pay-item-grid">
                    {items.map((item) => {
                      const visual = itemVisual(item.id);
                      const selected = itemId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`pay-item-chip ${selected ? 'is-selected' : ''}`}
                          onClick={() => setItemId(item.id)}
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
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        aria-label="Decrease quantity"
                      >
                        <Minus size={14} aria-hidden="true" />
                      </button>
                      <span className="qty-value">{quantity}</span>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => setQuantity((q) => Math.min(999, q + 1))}
                        aria-label="Increase quantity"
                      >
                        <Plus size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="field">
                    <label htmlFor="pay-amount">Total amount paid (₹)</label>
                    <input
                      id="pay-amount"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      required
                    />
                    <small className="field-hint">Enter the full amount paid for all units (not the per-pack price).</small>
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="pay-note">Note (optional)</label>
                  <input
                    id="pay-note"
                    type="text"
                    placeholder="e.g. 2kg chicken from market"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button type="submit" className="btn btn-primary" disabled={submitting || guests.length === 0}>
                    {submitting ? 'Saving…' : editingId ? 'Save changes' : 'Add purchase'}
                  </button>
                  {editingId ? (
                    <button type="button" className="btn btn-outline" onClick={cancelEdit}>
                      Cancel
                    </button>
                  ) : null}
                </div>
              </form>
            </section>

            <section className="admin-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '12px' }}>
                <h2 style={{ margin: 0 }}>Per-person spend &amp; split</h2>
                {summary.breakdown.length > 0 ? (
                  <button type="button" className="btn btn-outline btn-sm" onClick={handleCopySplit}>
                    {copiedSplit ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                    {copiedSplit ? 'Copied' : 'Copy split'}
                  </button>
                ) : null}
              </div>
              {summary.breakdown.length === 0 ? (
                <p className="admin-empty">No guests found yet.</p>
              ) : (
                <ul className="split-list">
                  {summary.breakdown.map((entry) => (
                    <li className="split-row" key={entry.id}>
                      <div>
                        <strong>{entry.name}</strong>
                        <small>Paid {formatMoney(entry.spent)}</small>
                      </div>
                      <span className={`split-badge ${entry.balance >= 0 ? 'is-plus' : 'is-minus'}`}>
                        {entry.balance >= 0
                          ? `Gets ${formatMoney(entry.balance)}`
                          : `Owes ${formatMoney(Math.abs(entry.balance))}`}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="admin-card" style={{ marginTop: '20px' }}>
            <h2>Purchase log</h2>
            {payments.length === 0 ? (
              <p className="admin-empty">No purchases logged yet.</p>
            ) : (
              <ul className="split-list">
                {payments.map((p) => {
                  const visual = itemVisual(p.itemId);
                  const matchedItem = items.find((i) => i.id === p.itemId);
                  return (
                    <li className="split-row" key={p.id}>
                      <div className="pay-log-left">
                        <span className="pay-item-emoji" style={{ background: visual.bg }} aria-hidden="true">
                          {matchedItem?.imageUrl ? (
                            <img src={matchedItem.imageUrl} alt="" className="pay-item-thumb" />
                          ) : (
                            visual.emoji
                          )}
                        </span>
                        <div>
                          <strong>
                            {p.quantity}× {p.itemName}
                          </strong>
                          <small>
                            {p.guestName} · {formatDateTime(p.createdAt)}
                            {p.note ? ` · ${p.note}` : ''}
                          </small>
                        </div>
                      </div>
                      <div className="pay-log-right">
                        <strong>{formatMoney(p.amount)}</strong>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => startEdit(p)}
                          aria-label={`Edit ${p.itemName} purchase`}
                        >
                          <Pencil size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => handleDelete(p.id)}
                          aria-label={`Delete ${p.itemName} purchase`}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
