import { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserQRCodeReader } from '@zxing/browser';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  History,
  Keyboard,
  ScanLine,
  ShieldAlert,
  Trash2,
  TriangleAlert,
  Upload,
  UserCheck,
  Users,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { api, extractPassCode, formatDateTime, formatTimeOnly } from '../lib/api.js';

const RESULT_META = {
  admitted: { eyebrow: 'ADMITTED · LET THEM IN', title: 'Welcome!', tone: 'good', Icon: CheckCircle2 },
  already_checked_in: { eyebrow: 'ENTRY DENIED', title: 'Already used', tone: 'warn', Icon: TriangleAlert },
  revoked: { eyebrow: 'ENTRY DENIED', title: 'Pass revoked', tone: 'bad', Icon: ShieldAlert },
  invalid: { eyebrow: 'ENTRY DENIED', title: 'Pass not found', tone: 'bad', Icon: XCircle },
  error: { eyebrow: 'SCAN FAILED', title: 'Scan failed', tone: 'neutral', Icon: WifiOff },
};

const HISTORY_LABELS = {
  admitted: 'Admitted',
  already_checked_in: 'Already used',
  revoked: 'Revoked',
  invalid: 'Invalid pass',
  error: 'Scan failed',
};

function makeKey() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function ResultCard({ result }) {
  if (!result) {
    return (
      <section className="scan-result scan-result-idle" aria-live="polite">
        <span className="scan-result-icon">
          <ScanLine size={40} aria-hidden="true" />
        </span>
        <p className="scan-result-eyebrow">Ready to scan</p>
        <h2 className="scan-result-name">Scan a QR code.</h2>
        <p className="scan-result-message">
          Start the camera and point it at the guest&apos;s QR code. You can also upload a photo of the pass or type the pass
          code.
        </p>
        <div className="scan-idle-rules">
          <span>
            <CheckCircle2 size={15} aria-hidden="true" /> Active, unused pass: let them in
          </span>
          <span>
            <XCircle size={15} aria-hidden="true" /> Used, revoked or unknown pass: deny entry
          </span>
        </div>
      </section>
    );
  }

  const meta = RESULT_META[result.result] || RESULT_META.error;
  const Icon = meta.Icon;

  return (
    <section className={`scan-result scan-result-${meta.tone}`} role="status" aria-live="assertive">
      <div className="scan-result-top">
        <span className="scan-result-icon">
          <Icon size={44} aria-hidden="true" />
        </span>
        <span className="scan-result-source">
          {result.source === 'manual' ? 'Manual code' : result.source === 'upload' ? 'Uploaded image' : 'Camera scan'}
        </span>
      </div>
      <p className="scan-result-eyebrow">{meta.eyebrow}</p>
      <h2 className="scan-result-name">{result.guest ? result.guest.name : meta.title}</h2>
      <p className="scan-result-message">{result.message}</p>

      {result.guest ? (
        <div className="scan-result-meta">
          <div>
            <small>Pass ID</small>
            <strong>{result.guest.id}</strong>
          </div>
          <div>
            <small>{result.result === 'admitted' || result.result === 'already_checked_in' ? 'Checked in at' : 'Pass status'}</small>
            <strong>
              {result.result === 'admitted' || result.result === 'already_checked_in'
                ? formatDateTime(result.checkedInAt || result.guest.checkedInAt)
                : 'Revoked'}
            </strong>
          </div>
        </div>
      ) : null}

      {result.result === 'admitted' ? (
        <div className="scan-result-callout scan-callout-good">
          <CheckCircle2 size={17} aria-hidden="true" />
          Admit this guest. The pass is now used, one entry only.
        </div>
      ) : null}
      {result.result === 'already_checked_in' ? (
        <div className="scan-result-callout scan-callout-warn">
          <TriangleAlert size={17} aria-hidden="true" />
          Do not admit again. One scan, one entry.
        </div>
      ) : null}
      {result.result === 'revoked' ? (
        <div className="scan-result-callout scan-callout-bad">
          <ShieldAlert size={17} aria-hidden="true" />
          Deny entry. Contact the event lead if you need help.
        </div>
      ) : null}
      {result.result === 'invalid' ? (
        <div className="scan-result-callout scan-callout-bad">
          <XCircle size={17} aria-hidden="true" />
          Deny entry. No guest has this pass.
        </div>
      ) : null}
      {result.result === 'error' ? (
        <div className="scan-result-callout scan-callout-neutral">
          <WifiOff size={17} aria-hidden="true" />
          Try again. If it keeps failing, ask for help at the entry desk.
        </div>
      ) : null}
    </section>
  );
}

export default function ScannerPage() {
  const [cameraState, setCameraState] = useState('idle');
  const [cameraError, setCameraError] = useState('');
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [stats, setStats] = useState(null);
  const [manualCode, setManualCode] = useState('');
  const [manualError, setManualError] = useState('');
  const [processing, setProcessing] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);

  const videoRef = useRef(null);
  const controlsRef = useRef(null);
  const cameraRunRef = useRef(0);
  const processingRef = useRef(false);
  const pausedRef = useRef(false);
  const lastScanRef = useRef({ payload: '', at: 0 });
  const resumeTimerRef = useRef(null);
  const mountedRef = useRef(true);
  const handleDecodedRef = useRef(() => {});

  const submitPayload = useCallback(async (payload, source = 'camera') => {
    if (processingRef.current) return;
    processingRef.current = true;
    pausedRef.current = true;
    setProcessing(true);
    const scannedAt = new Date().toISOString();
    let next;

    try {
      const data = await api('/api/admin/scan', { method: 'POST', body: { payload } });
      next = { ...data, scannedAt, source, key: makeKey() };
      if (data.stats) setStats(data.stats);
    } catch (error) {
      next = {
        result: 'error',
        admitted: false,
        message: error.message || 'The scan could not be checked. Please try again.',
        scannedAt,
        source,
        key: makeKey(),
      };
    }

    if (mountedRef.current) {
      setResult(next);
      setHistory((items) => [next, ...items].slice(0, 8));
      setProcessing(false);
    }
    processingRef.current = false;

    clearTimeout(resumeTimerRef.current);
    if (mountedRef.current) {
      resumeTimerRef.current = window.setTimeout(() => {
        pausedRef.current = false;
      }, 1900);
    }
  }, []);

  const handleDecoded = useCallback(
    (payload) => {
      if (processingRef.current || pausedRef.current) return;
      const now = Date.now();
      const last = lastScanRef.current;
      if (last.payload === payload && now - last.at < 6000) return;
      lastScanRef.current = { payload, at: now };
      submitPayload(payload, 'camera');
    },
    [submitPayload]
  );

  useEffect(() => {
    handleDecodedRef.current = handleDecoded;
  }, [handleDecoded]);

  useEffect(() => {
    document.title = 'Scanner · Entry desk';
    mountedRef.current = true;

    api('/api/admin/overview')
      .then((data) => {
        if (mountedRef.current) setStats(data.stats);
      })
      .catch(() => {});

    return () => {
      mountedRef.current = false;
      cameraRunRef.current += 1;
      clearTimeout(resumeTimerRef.current);
      try {
        controlsRef.current?.stop();
      } catch {
        // Camera may already be stopped.
      }
      controlsRef.current = null;
      const video = videoRef.current;
      if (video?.srcObject) {
        video.srcObject.getTracks().forEach((track) => track.stop());
        video.srcObject = null;
      }
    };
  }, []);

  function stopCamera(updateState = true) {
    cameraRunRef.current += 1;
    clearTimeout(resumeTimerRef.current);
    pausedRef.current = false;
    try {
      controlsRef.current?.stop();
    } catch {
      // Camera may already be stopped.
    }
    controlsRef.current = null;
    const video = videoRef.current;
    if (video?.srcObject) {
      try {
        video.srcObject.getTracks().forEach((track) => track.stop());
      } catch {
        // Stream may already be closed.
      }
      video.srcObject = null;
    }
    if (updateState) setCameraState('idle');
  }

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState('error');
      setCameraError(
        'This browser cannot open the camera here. Use the QR image upload or type the pass code instead.'
      );
      return;
    }

    stopCamera(false);
    const runId = cameraRunRef.current;
    setCameraError('');
    setCameraState('starting');

    const reader = new BrowserQRCodeReader();
    try {
      const controls = await reader.decodeFromConstraints(
        { audio: false, video: { facingMode: { ideal: 'environment' } } },
        videoRef.current,
        (decodeResult) => {
          if (decodeResult) handleDecodedRef.current(decodeResult.getText());
        }
      );
      if (!mountedRef.current || cameraRunRef.current !== runId) {
        try {
          controls.stop();
        } catch {
          // Camera already stopped.
        }
        return;
      }
      controlsRef.current = controls;
      setCameraState('running');
    } catch (error) {
      if (!mountedRef.current || cameraRunRef.current !== runId) return;
      setCameraState('error');
      const name = error?.name || '';
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        setCameraError('Camera access was blocked. Allow camera permission for this site in your browser settings, then try again.');
      } else if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError') {
        setCameraError('No camera was found on this device. Use the QR image upload or type the pass code instead.');
      } else if (name === 'NotReadableError' || name === 'TrackStartError') {
        setCameraError('The camera is busy in another app. Close that app, then try again.');
      } else {
        setCameraError('Could not start the camera. Check your browser permission, or use the image upload or pass code instead.');
      }
    }
  }

  async function handleImageUpload(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setResult({
        result: 'error',
        admitted: false,
        message: 'That file is not an image. Upload a PNG, JPG or screenshot of the pass.',
        scannedAt: new Date().toISOString(),
        source: 'upload',
        key: makeKey(),
      });
      return;
    }

    setImageBusy(true);
    const url = URL.createObjectURL(file);
    try {
      const reader = new BrowserQRCodeReader();
      const decoded = await reader.decodeFromImageUrl(url);
      await submitPayload(decoded.getText(), 'upload');
    } catch {
      if (mountedRef.current) {
        const next = {
          result: 'error',
          admitted: false,
          message: 'No QR code was found in that image. Use a clear, straight-on image of the pass and try again.',
          scannedAt: new Date().toISOString(),
          source: 'upload',
          key: makeKey(),
        };
        setResult(next);
        setHistory((items) => [next, ...items].slice(0, 8));
      }
    } finally {
      URL.revokeObjectURL(url);
      if (mountedRef.current) setImageBusy(false);
    }
  }

  async function handleManualSubmit(event) {
    event.preventDefault();
    const code = extractPassCode(manualCode);
    if (!code) {
      setManualError('Enter a pass code to check.');
      return;
    }
    setManualError('');
    setManualCode('');
    await submitPayload(code, 'manual');
  }

  const isLive = cameraState === 'running';
  const liveStats = stats || { checkedIn: 0, active: 0, waiting: 0, attendanceRate: 0 };

  let placeholderTitle = 'Camera is off';
  let placeholderText = 'Start the camera to scan a pass.';
  if (cameraState === 'starting') {
    placeholderTitle = 'Opening the camera…';
    placeholderText = 'Say yes if the browser asks for camera access.';
  } else if (cameraState === 'error') {
    placeholderTitle = 'Camera unavailable';
    placeholderText = 'Try again, or use the upload and pass code options below.';
  }

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <div>
          <p className="eyebrow">The gate</p>
          <h1>Scan passes at the gate.</h1>
          <p className="admin-page-sub">Scan a pass. Active, unused passes get in once. Used, revoked or unknown passes are turned away.</p>
        </div>
        <div className="admin-head-actions">
          <span className="scanner-shift-chip">
            <span className="live-dot" /> Gate open
          </span>
        </div>
      </header>

      <div className="scanner-grid">
        <section className="panel scanner-panel">
          <div className="scanner-panel-head">
            <div>
              <p className="eyebrow">Camera</p>
              <h2>Scan a pass</h2>
            </div>
            <span className={`camera-status ${isLive ? 'is-live' : cameraState === 'error' ? 'is-error' : ''}`}>
              <span className="camera-status-dot" />
              {isLive ? 'Camera live' : cameraState === 'starting' ? 'Starting…' : cameraState === 'error' ? 'Camera error' : 'Camera off'}
            </span>
          </div>

          <div className={`camera-stage ${isLive ? 'is-live' : ''}`}>
            <video ref={videoRef} muted playsInline aria-label="Camera preview for scanning QR passes" />
            {!isLive ? (
              <div className="camera-placeholder">
                {cameraState === 'starting' ? (
                  <span className="spinner spinner-light" aria-hidden="true" />
                ) : cameraState === 'error' ? (
                  <CameraOff size={42} aria-hidden="true" />
                ) : (
                  <Camera size={42} aria-hidden="true" />
                )}
                <strong>{placeholderTitle}</strong>
                <span>{placeholderText}</span>
              </div>
            ) : null}
            {isLive ? (
              <>
                <div className="scan-frame" aria-hidden="true">
                  <i className="scan-corner scan-corner-tl" />
                  <i className="scan-corner scan-corner-tr" />
                  <i className="scan-corner scan-corner-bl" />
                  <i className="scan-corner scan-corner-br" />
                  <span className="scan-line" />
                </div>
                <span className="camera-live-badge">
                  <span className="live-dot" />
                  {processing ? 'Checking pass…' : 'Hold the QR code inside the frame'}
                </span>
              </>
            ) : null}
          </div>

          {cameraState === 'error' && cameraError ? (
            <p className="camera-error" role="alert">
              <CameraOff size={17} aria-hidden="true" />
              {cameraError}
            </p>
          ) : null}

          <div className="scanner-controls">
            {isLive ? (
              <button type="button" className="btn btn-outline" onClick={() => stopCamera(true)}>
                <CameraOff size={18} aria-hidden="true" />
                Stop camera
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={startCamera} disabled={cameraState === 'starting'}>
                <Camera size={18} aria-hidden="true" />
                {cameraState === 'starting' ? 'Starting camera…' : cameraState === 'error' ? 'Try camera again' : 'Start camera'}
              </button>
            )}

            <label className={`btn btn-outline file-button ${processing || imageBusy ? 'is-disabled' : ''}`}>
              <Upload size={18} aria-hidden="true" />
              {imageBusy ? 'Reading image…' : 'Upload QR image'}
              <input type="file" accept="image/*" onChange={handleImageUpload} disabled={processing || imageBusy} />
            </label>
          </div>

          <div className="scanner-manual">
            <div className="scanner-manual-head">
              <Keyboard size={17} aria-hidden="true" />
              <span>No camera? Type the pass code or paste the QR text.</span>
            </div>
            <form className="manual-form" onSubmit={handleManualSubmit} noValidate>
              <label className="sr-only" htmlFor="manual-code">
                Pass code
              </label>
              <input
                id="manual-code"
                type="text"
                value={manualCode}
                onChange={(event) => {
                  setManualCode(event.target.value);
                  if (manualError) setManualError('');
                }}
                placeholder="Pass code, pass link or pasted QR text"
                autoComplete="off"
                spellCheck="false"
                aria-invalid={Boolean(manualError)}
                aria-describedby={manualError ? 'manual-code-error' : undefined}
              />
              <button type="submit" className="btn btn-dark" disabled={processing || !manualCode.trim()}>
                {processing ? 'Checking…' : 'Check pass'}
              </button>
            </form>
            {manualError ? (
              <p className="field-error" id="manual-code-error" role="alert">
                {manualError}
              </p>
            ) : null}
          </div>
        </section>

        <div className="scanner-side">
          <ResultCard result={result} />

          <section className="panel scanner-stats-panel">
            <div className="scanner-stats-head">
              <div>
                <p className="eyebrow">Attendance</p>
                <h3>Guests inside</h3>
              </div>
              <strong className="scanner-stats-count">
                {liveStats.checkedIn} <span>/ {liveStats.active}</span>
              </strong>
            </div>
            <div className="progress-bar" aria-hidden="true">
              <span style={{ width: `${Math.min(100, liveStats.attendanceRate)}%` }} />
            </div>
            <div className="scanner-stats-row">
              <span>
                <UserCheck size={15} aria-hidden="true" /> {liveStats.checkedIn} checked in
              </span>
              <span>
                <Clock size={15} aria-hidden="true" /> {liveStats.waiting} still expected
              </span>
              <span>
                <Users size={15} aria-hidden="true" /> {liveStats.active} active passes
              </span>
            </div>
          </section>

          <section className="panel scan-history">
            <div className="panel-head">
              <div>
                <p className="eyebrow">This session</p>
                <h2>Recent scans</h2>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setHistory([])}
                disabled={history.length === 0}
              >
                <Trash2 size={15} aria-hidden="true" />
                Clear
              </button>
            </div>

            {history.length === 0 ? (
              <p className="scan-history-empty">
                <History size={18} aria-hidden="true" />
                Scans you make here will show up in this list.
              </p>
            ) : (
              <ul className="scan-history-list">
                {history.map((entry) => (
                  <li key={entry.key} className={`scan-history-item history-${entry.result}`}>
                    <span className="history-dot" aria-hidden="true" />
                    <div className="history-copy">
                      <strong>{entry.guest ? entry.guest.name : HISTORY_LABELS[entry.result]}</strong>
                      <span>
                        {HISTORY_LABELS[entry.result]}
                        {entry.guest ? ` · ${entry.guest.id}` : ''}
                      </span>
                    </div>
                    <time dateTime={entry.scannedAt}>{formatTimeOnly(entry.scannedAt)}</time>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <p className="scanner-footnote">
            This list shows scans from this session only. All scans are saved under{' '}
            <a href="/admin/activity">Activity</a>.
          </p>
        </div>
      </div>
    </div>
  );
}
