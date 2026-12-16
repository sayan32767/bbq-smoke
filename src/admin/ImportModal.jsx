import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Upload,
  UserPlus,
} from 'lucide-react';
import Modal from '../components/Modal.jsx';
import { api } from '../lib/api.js';
import { useToast } from '../components/Toast.jsx';

const SAMPLE_CSV = `name,email,phone,duty,note
Maya Fernandes,maya@example.com,+1 555 010 1001,Grill master,Vegetarian
Arjun Mehta,arjun@example.com,+1 555 010 1002,Marinades,
Sofia Alvarez,sofia@example.com,,Set up plates,Brings dessert
`;

function downloadSample() {
  const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'bbq-guest-import-sample.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function ImportModal({ open, onClose, onImported }) {
  const [csvText, setCsvText] = useState('');
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const { notify } = useToast();

  useEffect(() => {
    if (!open) return;
    setCsvText('');
    setFileName('');
    setError('');
    setResult(null);
    setBusy(false);
  }, [open]);

  async function handleFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 300000) {
      setError('That file is larger than 300 KB. Split it into smaller lists.');
      return;
    }
    try {
      const text = await file.text();
      setCsvText(text);
      setFileName(file.name);
      setError('');
    } catch {
      setError('Could not read that file. Try pasting the CSV text below instead.');
    }
  }

  async function handleImport(event) {
    event.preventDefault();
    if (!csvText.trim()) {
      setError('Choose a CSV file or paste CSV text first.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const data = await api('/api/admin/guests/import', { method: 'POST', body: { csv: csvText } });
      setResult(data);
      if (data.importedCount > 0) {
        notify(`Imported ${data.importedCount} guest${data.importedCount === 1 ? '' : 's'}. Passes are ready.`, 'success');
        onImported(data);
      } else {
        notify('No guests were imported. Check the skipped rows.', 'info');
      }
    } catch (err) {
      setError(err.message || 'Could not import the CSV.');
    } finally {
      setBusy(false);
    }
  }

  function resetForAnother() {
    setResult(null);
    setCsvText('');
    setFileName('');
    setError('');
  }

  return (
    <Modal open={open} onClose={onClose} eyebrow="Import" title="Import guests from CSV" size="lg">
      {result ? (
        <div className="import-result">
          <div className={`import-result-hero ${result.importedCount > 0 ? 'is-good' : 'is-warn'}`}>
            <span className="import-result-icon">
              {result.importedCount > 0 ? <CheckCircle2 size={28} aria-hidden="true" /> : <AlertTriangle size={28} aria-hidden="true" />}
            </span>
            <div>
              <h3>
                {result.importedCount} guest{result.importedCount === 1 ? '' : 's'} imported
              </h3>
              <p>
                {result.skippedCount === 0
                  ? 'Every row was accepted. Each guest got a personal QR pass.'
                  : `${result.skippedCount} row${result.skippedCount === 1 ? ' was' : 's were'} skipped. Review the list below.`}
              </p>
            </div>
          </div>

          {result.imported.length > 0 ? (
            <div className="import-list-block">
              <h4>New passes</h4>
              <ul className="import-name-list">
                {result.imported.map((guest) => (
                  <li key={guest.id}>
                    <span className="mono">{guest.id}</span>
                    {guest.name}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {result.skipped.length > 0 ? (
            <div className="import-list-block">
              <h4>Skipped rows</h4>
              <ul className="import-skipped-list">
                {result.skipped.map((row, index) => (
                  <li key={`${row.row}-${row.name}-${index}`}>
                    <span className="skip-row">{row.row === '—' ? '—' : `Row ${row.row}`}</span>
                    <div>
                      <strong>{row.name}</strong>
                      <small>{row.reason}</small>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="modal-form-actions">
            <button type="button" className="btn btn-outline" onClick={resetForAnother}>
              <RotateCcw size={16} aria-hidden="true" />
              Import another list
            </button>
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      ) : (
        <form className="modal-form" onSubmit={handleImport} noValidate>
          <div className="import-how">
            <FileSpreadsheet size={20} aria-hidden="true" />
            <p>
              Use a CSV with a header row. <code>name</code> is required. <code>email</code>, <code>phone</code>,{' '}
              <code>duty</code> and <code>note</code> are optional. Every row becomes one guest and one personal pass. Already-used
              emails or phone numbers are skipped.
            </p>
          </div>

          <div className="import-actions-row">
            <label className="btn btn-outline file-button">
              <Upload size={17} aria-hidden="true" />
              {fileName ? 'Choose a different file' : 'Choose CSV file'}
              <input type="file" accept=".csv,text/csv" onChange={handleFile} />
            </label>
            <button type="button" className="btn btn-ghost btn-sm" onClick={downloadSample}>
              <Download size={16} aria-hidden="true" />
              Download sample CSV
            </button>
            {fileName ? (
              <span className="file-chosen">
                <FileSpreadsheet size={15} aria-hidden="true" />
                {fileName}
              </span>
            ) : null}
          </div>

          <div className="field">
            <label htmlFor="csv-text">Or paste CSV text</label>
            <textarea
              id="csv-text"
              className="csv-textarea"
              rows={8}
              value={csvText}
              onChange={(event) => {
                setCsvText(event.target.value);
                if (!event.target.value) setFileName('');
                if (error) setError('');
              }}
              spellCheck="false"
              placeholder={'name,email,phone,duty,note\nMaya Fernandes,maya@example.com,+1 555 010 1001,Grill master,Vegetarian'}
            />
            <small className="field-hint">Up to 500 guests per import. You can edit the text after choosing a file.</small>
          </div>

          {error ? (
            <p className="field-error form-alert" role="alert">
              <AlertTriangle size={16} aria-hidden="true" />
              {error}
            </p>
          ) : null}

          <div className="modal-form-actions">
            <span className="modal-form-note">
              <UserPlus size={15} aria-hidden="true" />
              Each imported guest gets a unique pass.
            </span>
            <div className="modal-form-buttons">
              <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy || !csvText.trim()}>
                <Upload size={17} aria-hidden="true" />
                {busy ? 'Importing…' : 'Import guests'}
              </button>
            </div>
          </div>
        </form>
      )}
    </Modal>
  );
}
