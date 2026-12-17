import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, ExternalLink, QrCode, RefreshCw } from 'lucide-react';
import { api, formatDateTime } from '../lib/api.js';
import { useToast } from '../components/Toast.jsx';

const CATEGORIES = [
  { key: 'overall', label: 'Overall' },
  { key: 'food', label: 'Food' },
  { key: 'service', label: 'Service' },
  { key: 'gaming', label: 'Gaming' },
  { key: 'songs', label: 'Songs' },
  { key: 'drinks', label: 'Drinks' },
  { key: 'venue', label: 'Venue' },
];

const RATING_LABELS = {
  very_positive: 'Very positive',
  positive: 'Positive',
  neutral: 'Neutral',
  negative: 'Negative',
  very_negative: 'Very negative',
};

export default function FeedbackPage() {
  const [responses, setResponses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [qrUrl, setQrUrl] = useState('');
  const [feedbackUrl, setFeedbackUrl] = useState('');
  const { notify } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api('/api/admin/feedback');
      setResponses(data.responses || []);
      // Always use the address in the browser: local admin gives the local
      // link, and live admin gives the deployed link.
      setFeedbackUrl(`${window.location.origin}/feedback`);
    } catch (err) {
      notify(err.message || 'Could not load feedback.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    document.title = 'Feedback · Entry desk';
    load();
  }, [load]);

  useEffect(() => {
    if (!feedbackUrl) return;
    QRCode.toDataURL(feedbackUrl, { width: 720, margin: 2, color: { dark: '#1f2a24', light: '#ffffff' } })
      .then(setQrUrl)
      .catch(() => setQrUrl(''));
  }, [feedbackUrl]);

  function downloadQr() {
    if (!qrUrl) return;
    const link = document.createElement('a');
    link.href = qrUrl;
    link.download = 'bbq-feedback-qr.png';
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <p className="eyebrow">Guest feedback</p>
          <h1>Feedback.</h1>
          <p className="admin-page-sub">
            Show the QR code at the venue. Guests scan it and rate each part of the event.
          </p>
        </div>
        <div className="admin-head-actions">
          <button type="button" className="btn btn-outline" onClick={load} disabled={loading}>
            <RefreshCw size={16} aria-hidden="true" />
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
          <a className="btn btn-primary" href="/api/admin/feedback/export.csv" download>
            <Download size={16} aria-hidden="true" />
            Export CSV
          </a>
        </div>
      </header>

      <section className="admin-card feedback-qr-card">
        <div className="feedback-qr-art">
          {qrUrl ? (
            <img src={qrUrl} alt="QR code for the feedback form" width={220} height={220} />
          ) : (
            <span className="spinner" aria-label="Making QR code" />
          )}
        </div>
        <div className="feedback-qr-copy">
          <p className="eyebrow">
            <QrCode size={14} aria-hidden="true" /> Feedback QR code
          </p>
          <h2>One scan opens the form.</h2>
          <p>
            Print it or show it on a screen. Guests open the form in their phone browser, then
            check their pass before they answer.
          </p>
          <p className="feedback-qr-url">{feedbackUrl || '…'}</p>
          <div className="feedback-qr-actions">
            <button type="button" className="btn btn-primary" onClick={downloadQr} disabled={!qrUrl}>
              <Download size={16} aria-hidden="true" />
              Download QR (PNG)
            </button>
            <a className="btn btn-outline" href="/feedback" target="_blank" rel="noreferrer">
              Open form
              <ExternalLink size={15} aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>

      <section className="admin-card feedback-responses-card">
        <div className="feedback-responses-head">
          <h2>Responses</h2>
          <span className="bbq-item-cat">
            {responses.length} {responses.length === 1 ? 'response' : 'responses'}
          </span>
        </div>

        {loading && responses.length === 0 ? (
          <div className="admin-loading">
            <span className="spinner" aria-label="Loading feedback" />
          </div>
        ) : responses.length === 0 ? (
          <p className="admin-empty">No feedback yet. Responses will show here.</p>
        ) : (
          <div className="feedback-table-wrap">
            <table className="feedback-table">
              <thead>
                <tr>
                  <th>Sent at</th>
                  <th>Guest</th>
                  {CATEGORIES.map((c) => (
                    <th key={c.key}>{c.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {responses.map((entry) => (
                  <tr key={entry.id}>
                    <td>{formatDateTime(entry.createdAt)}</td>
                    <td>{entry.guestName || '—'}</td>
                    {CATEGORIES.map((c) => {
                      const value = entry.ratings?.[c.key];
                      return (
                        <td key={c.key}>
                          <span className={`feedback-pill feedback-pill-${value}`}>
                            {RATING_LABELS[value] || '—'}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
