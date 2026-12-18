// Google Drive photo storage. Photos stay in one Drive folder owned by the
// host's Google account. The app only streams uploads in, lists photos, and
// serves small thumbnails. It never deletes files.

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
const REFRESH_TOKEN = process.env.GOOGLE_REFRESH_TOKEN || '';
const FOLDER_ID = process.env.GOOGLE_DRIVE_FOLDER_ID || '';

const API = 'https://www.googleapis.com/drive/v3';

let tokenCache = { token: '', expiresAt: 0 };

export function isDriveConfigured() {
  return Boolean(CLIENT_ID && CLIENT_SECRET && REFRESH_TOKEN && FOLDER_ID);
}

export function getDriveFolderUrl() {
  return isDriveConfigured() ? `https://drive.google.com/drive/folders/${FOLDER_ID}` : '';
}

async function getAccessToken() {
  if (!isDriveConfigured()) {
    const err = new Error('Photo storage is not set up yet.');
    err.status = 503;
    throw err;
  }
  if (tokenCache.token && Date.now() < tokenCache.expiresAt - 60000) {
    return tokenCache.token;
  }
  const body = new URLSearchParams({
    client_id: CLIENT_ID,
    client_secret: CLIENT_SECRET,
    refresh_token: REFRESH_TOKEN,
    grant_type: 'refresh_token',
  });
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    const err = new Error('Could not connect to Google Drive. Check the Google credentials.');
    err.status = 502;
    throw err;
  }
  tokenCache = {
    token: data.access_token,
    expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
  };
  return tokenCache.token;
}

function driveError(res, fallback) {
  const err = new Error(fallback);
  err.status = res.status === 401 ? 502 : res.status >= 500 ? 502 : 400;
  return err;
}

function thumbLinkFor(link, size) {
  if (!link) return '';
  const suffix = size === 'full' ? '=w2048' : '=w480';
  const base = link.replace(/=s\d+(-c)?$/, '').replace(/=w\d+-h\d+.*$/, '');
  return `${base}${suffix}`;
}

export async function listPhotos({ pageSize = 24, pageToken = '' } = {}) {
  const token = await getAccessToken();
  const limit = Math.min(48, Math.max(1, Number(pageSize) || 24));
  const params = new URLSearchParams({
    q: `'${FOLDER_ID.replace(/'/g, "\\'")}' in parents and trashed = false and mimeType contains 'image/'`,
    orderBy: 'createdTime desc',
    pageSize: String(limit),
    fields: 'nextPageToken,files(id,name,mimeType,createdTime,size,thumbnailLink,owners(emailAddress,displayName))',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });
  if (pageToken) params.set('pageToken', pageToken);

  const res = await fetch(`${API}/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw driveError(res, 'Could not load photos from Google Drive.');
  const data = await res.json().catch(() => ({}));
      const photos = (data.files || []).map((file) => {
    const owner = file.owners?.[0] || {};
    const thumb = file.thumbnailLink || '';
    return {
      id: file.id,
      name: file.name || 'Photo',
      ownerEmail: owner.emailAddress || '',
      ownerName: owner.displayName || '',
      createdAt: file.createdTime || '',
      mimeType: file.mimeType || '',
      size: Number(file.size) || 0,
      thumbnailUrl: thumbLinkFor(thumb, 'thumb'),
      fullImageUrl: thumbLinkFor(thumb, 'full'),
    };
  });
  return { photos, nextPageToken: data.nextPageToken || '' };
}

// Share the photo folder with one guest email so they can upload directly
// in Google Drive. These helpers never delete files, only folder permissions.
export async function grantDriveAccess(email) {
  const value = String(email || '').trim().toLowerCase();
  if (!isDriveConfigured() || !value) return false;
  const token = await getAccessToken();
  const res = await fetch(`${API}/files/${encodeURIComponent(FOLDER_ID)}/permissions?sendNotificationEmail=false&supportsAllDrives=true&fields=id`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      type: 'user',
      role: 'writer',
      emailAddress: value,
    }),
  });
  if (res.ok) return true;
  const text = await res.text().catch(() => '');
  // A permission for this email may already exist. That is fine.
  if (res.status === 409 || /already exists/i.test(text)) return true;
  if (res.status === 403 && /cannotInviteNonGoogleUser/i.test(text)) return false;
  const err = new Error('Could not grant Google Drive upload access.');
  err.status = res.status >= 500 ? 502 : 400;
  throw err;
}

export async function revokeDriveAccess(email) {
  const value = String(email || '').trim().toLowerCase();
  if (!isDriveConfigured() || !value) return false;
  const token = await getAccessToken();
  const listRes = await fetch(`${API}/files/${encodeURIComponent(FOLDER_ID)}/permissions?fields=permissions(id,emailAddress,role,type)&supportsAllDrives=true`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!listRes.ok) {
    const err = new Error('Could not read Google Drive permissions.');
    err.status = listRes.status >= 500 ? 502 : 400;
    throw err;
  }
  const data = await listRes.json().catch(() => ({}));
  const permission = (data.permissions || []).find((item) => {
    return item.type === 'user'
      && item.role === 'writer'
      && String(item.emailAddress || '').toLowerCase() === value;
  });
  if (!permission?.id) return false;
  const delRes = await fetch(`${API}/files/${encodeURIComponent(FOLDER_ID)}/permissions/${encodeURIComponent(permission.id)}?supportsAllDrives=true`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!delRes.ok && delRes.status !== 404) {
    const err = new Error('Could not remove Google Drive upload access.');
    err.status = delRes.status >= 500 ? 502 : 400;
    throw err;
  }
  return true;
}
