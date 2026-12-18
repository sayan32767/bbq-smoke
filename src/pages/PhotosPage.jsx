import { useCallback, useEffect, useState } from 'react';
import { KeyRound, RefreshCw, ShieldCheck, UserRound, X } from 'lucide-react';
import SiteHeader from '../components/SiteHeader.jsx';
import SiteFooter from '../components/SiteFooter.jsx';
import { api, formatDateTime } from '../lib/api.js';

const PASS_KEY = 'bbq_pass_code';
const PAGE_SIZE = 24;

export default function PhotosPage() {
  const [photos, setPhotos] = useState([]);
  const [nextToken, setNextToken] = useState('');
  const [loadingPhotos, setLoadingPhotos] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [photosError, setPhotosError] = useState('');
  const [loadMoreError, setLoadMoreError] = useState('');

  const [passCode, setPassCode] = useState('');
  const [verifiedGuest, setVerifiedGuest] = useState(null);
  const [uploadUrl, setUploadUrl] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [passError, setPassError] = useState('');
  const [checkingPass, setCheckingPass] = useState(() => {
    try {
      return Boolean(window.localStorage.getItem(PASS_KEY));
    } catch {
      return false;
    }
  });

  const [lightbox, setLightbox] = useState(null);
  const [lightboxLoading, setLightboxLoading] = useState(false);
  const [brokenThumbs, setBrokenThumbs] = useState(() => new Set());

  const loadPhotos = useCallback(async (token = '', append = false) => {
    if (append) {
      setLoadingMore(true);
      setLoadMoreError('');
    } else {
      setLoadingPhotos(true);
      setPhotosError('');
    }
    try {
      const params = new URLSearchParams({ pageSize: String(PAGE_SIZE) });
      if (token) params.set('pageToken', token);
      const data = await api(`/api/photos?${params.toString()}`);
      const list = data.photos || [];
      setPhotos((prev) => (append ? [...prev, ...list] : list));
      setNextToken(data.nextPageToken || '');
    } catch (err) {
      if (append) setLoadMoreError(err.message || 'Could not load more photos.');
      else setPhotosError(err.message || 'Could not load the photos.');
    } finally {
      if (append) setLoadingMore(false);
      else setLoadingPhotos(false);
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
      const data = await api('/api/photos/verify', { method: 'POST', body: { code } });
      const savedCode = data.passCode || code;
      setVerifiedGuest(data.guest);
      setUploadUrl(data.uploadUrl || '');
      setPassCode(savedCode);
      try {
        window.localStorage.setItem(PASS_KEY, savedCode);
      } catch {
        // ignore
      }
      return data.guest;
    } catch (err) {
      setVerifiedGuest(null);
      setUploadUrl('');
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

  useEffect(() => {
    document.title = 'Photos · Smoke & Sizzle BBQ';
    window.scrollTo(0, 0);
    loadPhotos();
    try {
      const saved = window.localStorage.getItem(PASS_KEY) || '';
      if (saved) verifyPass(saved, true);
      else setCheckingPass(false);
    } catch {
      setCheckingPass(false);
    }
  }, [loadPhotos, verifyPass]);

  useEffect(() => {
    if (!lightbox) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setLightbox(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox]);

  function useAnotherPass() {
    setVerifiedGuest(null);
    setPassCode('');
    setPassError('');
    setUploadUrl('');
    try {
      window.localStorage.removeItem(PASS_KEY);
    } catch {
      // ignore
    }
  }

  const booting = checkingPass || (loadingPhotos && photos.length === 0 && !photosError);

  return (
    <div className="home room-page photos-page">
      <SiteHeader />

      <main className="room-main container">
        <div className="room-head">
          <p className="eyebrow">Photo wall</p>
          <h1>
            Keep the <em>memories.</em>
          </h1>
          <p>
            Upload your photos in Google Drive. Guests with a valid pass can add photos. Everyone can see the wall.
          </p>
        </div>

        {booting ? (
          <div className="admin-loading" aria-busy="true">
            <span className="spinner" aria-label="Loading photos" />
          </div>
        ) : (
          <>
            <section className="finder-card photo-upload-card" aria-labelledby="photo-upload-title">
              <div className="photo-card-head">
                <span className="photo-card-icon" aria-hidden="true">
                  <ShieldCheck size={22} />
                </span>
                <div>
                  <p className="eyebrow">Add your photos</p>
                  <h2 id="photo-upload-title">Upload to the photo wall</h2>
                </div>
              </div>

              {verifiedGuest ? (
                <>
                  <div className="photo-uploader-row">
                    <span className="photo-uploader">
                      <ShieldCheck size={16} aria-hidden="true" />
                      Uploading as {verifiedGuest.name}
                    </span>
                    <button type="button" className="gaming-text-btn" onClick={useAnotherPass}>
                      Use another pass
                    </button>
                  </div>

                  <p className="photo-pick-hint">
                    Open Google Drive and upload your photos there.
                  </p>
                  {uploadUrl ? (
                    <a className="btn btn-primary photo-upload-btn" href={uploadUrl} target="_blank" rel="noopener noreferrer" style={{ marginTop: '12px', padding: '0 28px' }}>
                      Open Google Drive to upload
                    </a>
                  ) : (
                    <p className="field-error" role="alert">
                      The photo wall is not set up yet.
                    </p>
                  )}
                </>
              ) : (
                <form
                  className="photo-pass-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    verifyPass(passCode, false);
                  }}
                  noValidate
                >
                  <div className="field">
                    <label htmlFor="photo-pass-code">Check your guest pass first</label>
                    <div className="photo-pass-row">
                      <input
                        id="photo-pass-code"
                        type="text"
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
                    <small className="field-hint">Only guests with a valid pass can upload photos.</small>
                    {passError ? (
                      <p className="field-error" role="alert" style={{ marginTop: '8px' }}>
                        {passError}
                      </p>
                    ) : null}
                  </div>
                </form>
              )}
            </section>

            <div className="photo-gallery-head">
              <h2>Photos from the party{photos.length > 0 ? ` (${photos.length}${nextToken ? '+' : ''})` : ''}</h2>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => loadPhotos()}
                disabled={loadingPhotos}
              >
                <RefreshCw size={15} aria-hidden="true" />
                {loadingPhotos ? 'Refreshing…' : 'Refresh'}
              </button>
            </div>

            {photosError ? (
              <div className="admin-card photo-message-card">
                <p className="admin-empty">{photosError}</p>
                <button type="button" className="btn btn-primary" onClick={() => loadPhotos()}>
                  Try again
                </button>
              </div>
            ) : photos.length === 0 ? (
              <div className="admin-card photo-message-card">
                <p className="admin-empty">No photos yet. Be the first guest to add one!</p>
              </div>
            ) : (
              <div className="photo-grid">
                {photos.map((photo) => (
                  <button
                    type="button"
                    className="photo-card"
                    key={photo.id}
                    onClick={() => { setLightboxLoading(true); setLightbox(photo); }}
                    aria-label={`Open photo by ${photo.uploader || 'guest'}`}
                  >
                    <span className="photo-thumb-wrap">
                      {brokenThumbs.has(photo.id) ? (
                        <span className="photo-thumb-fallback" aria-hidden="true">Photo</span>
                      ) : (
                        <img
                          src={photo.thumbnailUrl || ''}
                          alt={photo.name || 'Event photo'}
                          loading="lazy"
                          decoding="async"
                          onError={() => setBrokenThumbs((prev) => new Set(prev).add(photo.id))}
                        />
                      )}
                    </span>
                    <span className="photo-meta">
                      <span className="photo-uploader-name">
                        <UserRound size={14} aria-hidden="true" />
                        {photo.uploader || photo.ownerName || 'Guest'}
                      </span>
                      <span className="photo-date">{formatDateTime(photo.createdAt)}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}

            {loadMoreError ? (
              <p className="field-error photo-load-more-error" role="alert">
                {loadMoreError}
              </p>
            ) : null}

            {nextToken && !photosError ? (
              <div className="photo-load-more">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => loadPhotos(nextToken, true)}
                  disabled={loadingMore}
                >
                  {loadingMore ? <span className="spinner spinner-light" aria-hidden="true" /> : null}
                  {loadingMore ? 'Loading…' : 'Load more photos'}
                </button>
              </div>
            ) : null}
          </>
        )}
      </main>

      {lightbox ? (
        <div className="photo-lightbox" role="dialog" aria-modal="true" aria-label="Photo preview" onClick={() => setLightbox(null)}>
          <div className="photo-lightbox-inner" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="photo-lightbox-close"
              onClick={() => setLightbox(null)}
              aria-label="Close photo preview"
            >
              <X size={20} aria-hidden="true" />
            </button>
            {lightboxLoading ? (
              <div className="admin-loading" aria-busy="true">
                <span className="spinner" aria-label="Loading photo" />
              </div>
            ) : null}
            <img
              src={lightbox.fullImageUrl || lightbox.thumbnailUrl || ''}
              alt={lightbox.name || 'Event photo'}
              style={lightboxLoading ? { display: 'none' } : undefined}
              onLoad={() => setLightboxLoading(false)}
              onError={() => setLightboxLoading(false)}
            />
            <p>
              <strong>{lightbox.uploader || lightbox.ownerName || 'Guest'}</strong>
              {lightbox.createdAt ? ` · ${formatDateTime(lightbox.createdAt)}` : ''}
            </p>
          </div>
        </div>
      ) : null}

      <SiteFooter />
    </div>
  );
}
