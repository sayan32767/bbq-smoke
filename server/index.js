import 'dotenv/config';
import { resolveSongMetadata } from './songMeta.js';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import QRCode from 'qrcode';
import {
  getDb,
  getSettings,
  saveSettings,
  createGuest,
  normalizeDuties,
  findGuestById,
  findGuestByToken,
  deleteGuest,
  deleteActivityEntry,
  logActivity,
  getStats,
  commit,
  initStore,
  setPasscodeHash,
  getMailPasscodeHash,
  setMailPasscodeHash,
  markPassEmailed,
  clearDatabase,
  refreshDb,
  GAMING_SLOTS,
  isValidGamingSlot,
  getGamingBookings,
  findBookingById,
  bookGamingSlot,
  deleteGamingBooking,
  getGames,
  createGame,
  updateGame,
  deleteGame,
  getItems,
  voteItem,
  createItem,
  updateItem,
  deleteItem,
  getPayments,
  createPayment,
  updatePayment,
  deletePayment,
  getPaymentRequests,
  createPaymentRequest,
  reviewPaymentRequest,
  getSongs,
  findSongByUrl,
  requestSong,
  bumpSongRequest,
  deleteSong,
  addFeedback,
  getFeedback,
  FEEDBACK_CATEGORIES,
  FEEDBACK_RATINGS,
} from './store.js';
import {
  checkPasscode,
  makePasscodeHash,
  hasCustomPasscode,
  clearFailedLogins,
  clearSessionCookie,
  issueSessionCookie,
  isUsingDefaultPasscode,
  loginRateLimited,
  recordFailedLogin,
  requireAdmin,
  verifySessionCookie,
  checkMailPassphrase,
  hasMailPasscode,
  issueMailUnlockCookie,
  hasValidMailUnlock,
  requireMailUnlock,
} from './auth.js';
import { csvToGuests, guestsToCsv } from './csv.js';
import { buildIcs, buildQrPayload, formatTimeRange, parseScanPayload, renderPassPngBuffer, renderPassesZipBuffer, passFileName } from './passes.js';
import { MAIL_LOCAL_ONLY, mailConfigured, sendPassEmail, verifyMailer } from './mailer.js';
import { isDriveConfigured, listPhotos, getDriveFolderUrl, grantDriveAccess, revokeDriveAccess } from './drive.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.PORT) || 4000;
const HOST = process.env.HOST || '0.0.0.0';
const isProduction = process.env.NODE_ENV === 'production';
const app = express();

// Express 4 does not catch rejected promises from async handlers.
// Wrap every async route so a database error returns a 500 fast
// instead of leaving the request hanging.
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});

// Shared database: refresh state from Postgres before each API request
// so changes made by the other server (local or production) are visible.
app.use('/api', asyncHandler(async (req, res, next) => {
  if (req.path === '/health') return next();
  await refreshDb();
  return next();
}));

function cleanString(value, max) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, max);
}

function cleanEmail(value) {
  return cleanString(value, 160).toLowerCase();
}

function isValidEmail(email) {
  return !email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function normalizePhoneKey(phone) {
  return String(phone || '').replace(/\D/g, '');
}

function duplicateGuestMessage(guests, email, phone, ignoreId = null) {
  const phoneKey = normalizePhoneKey(phone);
  for (const guest of guests) {
    if (ignoreId && guest.id === ignoreId) continue;
    if (email && guest.email && guest.email.toLowerCase() === email) {
      return `A pass already exists for ${guest.name} with this email address.`;
    }
    if (phoneKey.length >= 6 && guest.phone && normalizePhoneKey(guest.phone) === phoneKey) {
      return `A pass already exists for ${guest.name} with this phone number.`;
    }
  }
  return null;
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function validateSettings(input) {
  const current = getSettings();
  const pick = (key, max) => (input[key] === undefined ? current[key] : cleanString(input[key], max));

  const next = {
    eventName: pick('eventName', 60),
    tagline: pick('tagline', 140),
    description: pick('description', 700),
    hostName: pick('hostName', 80),
    date: pick('date', 10),
    startTime: pick('startTime', 5),
    endTime: pick('endTime', 5),
    venueName: pick('venueName', 100),
    address: pick('address', 220),
    locationUrl: pick('locationUrl', 500),
    dressCode: pick('dressCode', 100),
    rsvpContact: pick('rsvpContact', 120),
    passNote: pick('passNote', 220),
  };

  if (!next.eventName) return { error: 'Event name is required.' };
  if (next.date && !isValidDate(next.date)) return { error: 'Event date is not valid.' };
  if (next.startTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(next.startTime)) return { error: 'Start time is not valid.' };
  if (next.endTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(next.endTime)) return { error: 'End time is not valid.' };
  if (next.startTime && next.endTime && next.endTime <= next.startTime) {
    return { error: 'End time must be after the start time.' };
  }
  if (next.locationUrl && !/^https?:\/\/[^\s]+$/i.test(next.locationUrl)) {
    return { error: 'Map link must start with http:// or https://.' };
  }
  return { settings: next };
}

function guestStatus(guest) {
  if (guest.revokedAt) return 'revoked';
  if (guest.checkedOutAt) return 'checked_out';
  if (guest.checkedInAt) return 'checked_in';
  return 'waiting';
}

function publicPass(guest) {
  return {
    id: guest.id,
    name: guest.name,
    token: guest.token,
    duties: Array.isArray(guest.duties) ? guest.duties : [],
    checkedInAt: guest.checkedInAt,
    checkedOutAt: guest.checkedOutAt || null,
    status: guestStatus(guest),
  };
}

function adminGuest(guest, origin) {
  return {
    ...guest,
    status: guestStatus(guest),
    passPath: `/pass/${guest.token}`,
    imageUrl: `/api/pass/${guest.token}/png`,
    pdfUrl: `/api/pass/${guest.token}/png`,
  };
}

function publicBaseUrl() {
  // Local only: the public address is read only when mail is sent from
  // this computer. In production the server uses the address of the
  // current request, so do not set this value on Render.
  if (isProduction) return '';
  const raw = String(process.env.PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');
  return raw || '';
}

function originFor(req) {
  const base = publicBaseUrl();
  if (base) return base;
  return `${req.protocol}://${req.get('host')}`;
}

function passUrlFor(req, guest) {
  return `${originFor(req)}/pass/${guest.token}`;
}

function mailStatus() {
  return {
    configured: mailConfigured(),
    hasPassphrase: hasMailPasscode(),
    unlocked: false,
  };
}

function previewPayload(raw) {
  return String(raw || '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
}

/* ---------------------------------- Public --------------------------------- */

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.get('/api/event', (req, res) => {
  res.json({ event: getSettings() });
});

function publicBooking(booking) {
  return { id: booking.id, slot: booking.slot, name: booking.name, game: booking.game, createdAt: booking.createdAt };
}

function gamingPayload() {
  const bookings = getGamingBookings();
  return {
    slots: GAMING_SLOTS.map((slot) => {
      const booking = bookings.find((item) => item.slot === slot);
      return { slot, available: !booking, booking: booking ? publicBooking(booking) : null };
    }),
  };
}

// Accept a pass code, or a full pass link like https://site/pass/<code>.
function passCodeFrom(value) {
  let code = cleanString(value, 200);
  if (!code) return '';
  const match = code.match(/\/pass\/([^/?#]+)/);
  if (match) {
    try {
      code = decodeURIComponent(match[1]);
    } catch {
      code = match[1];
    }
  }
  return code;
}

function guestFromPass(value) {
  const code = passCodeFrom(value);
  if (!code) return { error: 'Enter your guest pass code.', status: 400 };
  const guest = findGuestByToken(code);
  if (!guest) return { error: 'We could not find a pass with this code. Check the code on your pass.', status: 404 };
  if (guest.revokedAt) return { error: 'This pass was cancelled. Ask the host to restore it.', status: 403 };
  if (guest.checkedOutAt) return { error: 'You have already checked out, so you can no longer book a gaming slot.', status: 403 };
  return { guest };
}

// Light check for the pass entry page: return only the guest name for a pass code.
app.post('/api/pass/name', asyncHandler(async (req, res) => {
  const code = passCodeFrom(req.body?.code);
  if (!code) return res.status(400).json({ error: 'Enter your guest pass code.' });
  const guest = findGuestByToken(code);
  if (!guest) return res.status(404).json({ error: 'We could not find a pass with this code.' });
  if (guest.revokedAt) return res.status(410).json({ error: 'This pass was cancelled.' });
  return res.json({ name: guest.name });
}));

// Feedback is open only to guests who checked out. A revoked pass, or a guest
// who did not check out yet, cannot open the form.
function feedbackGuest(value) {
  const code = passCodeFrom(value);
  if (!code) return { error: 'Enter your guest pass code.', status: 400, code: 'code-required' };
  const guest = findGuestByToken(code);
  if (!guest) return { error: 'We could not find a pass with this code. Check the code on your pass.', status: 404, code: 'not-found' };
  if (guest.revokedAt) return { error: 'This pass was cancelled. Ask the host to restore it.', status: 403, code: 'revoked' };
  if (!guest.checkedOutAt) return { error: 'Feedback opens only after you check out. Please check out at the exit first.', status: 403, code: 'not-checked-out' };
  return { guest };
}

app.post('/api/feedback/verify', asyncHandler(async (req, res) => {
  const result = feedbackGuest(req.body?.code);
  const passCode = passCodeFrom(req.body?.code);
  if (result.error) return res.status(result.status).json({ error: result.error, code: result.code, passCode });
  return res.json({ guest: { name: result.guest.name }, passCode });
}));

app.get('/api/gaming', (req, res) => {
  res.json(gamingPayload());
});

app.get('/api/games', (req, res) => {
  res.json({ games: getGames() });
});

app.get('/api/items', (req, res) => {
  res.json({ items: getItems() });
});

app.post('/api/items/:id/request', asyncHandler(async (req, res) => {
  const delta = Number(req.body?.delta) < 0 ? -1 : 1;
  const item = voteItem(req.params.id, delta);
  if (!item) return res.status(404).json({ error: 'Item not found.' });
  await commit();
  return res.json({ item, items: getItems() });
}));

function parseMusicUrl(raw) {
  const text = cleanString(raw, 400);
  if (!text) return null;
  try {
    const u = new URL(text);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    const host = u.hostname.toLowerCase();
    const isYouTube =
      host === 'youtu.be' ||
      host === 'www.youtube.com' ||
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com';
    const isSpotify = host === 'open.spotify.com';
    if (!isYouTube && !isSpotify) return null;
    return { url: u.toString(), platform: isYouTube ? 'youtube' : 'spotify' };
  } catch {
    return null;
  }
}

app.get('/api/songs', (req, res) => {
  res.json({ songs: getSongs() });
});

app.post('/api/songs', asyncHandler(async (req, res) => {
  const auth = guestFromPass(req.body?.code);
  if (auth.error) return res.status(auth.status).json({ error: auth.error });

  const parsed = parseMusicUrl(req.body?.url);
  if (!parsed) {
    return res.status(400).json({ error: 'Please paste a valid YouTube or Spotify link.' });
  }

  const existing = findSongByUrl(parsed.url);
  if (existing) {
    const song = requestSong({ ...existing, guestName: auth.guest.name });
    await commit();
    return res.status(200).json({ song, songs: getSongs() });
  }

  const meta = await resolveSongMetadata(parsed);
  const song = requestSong({ ...meta, guestName: auth.guest.name });
  await commit();
  return res.status(201).json({ song, songs: getSongs() });
}));

app.post('/api/feedback', asyncHandler(async (req, res) => {
  const auth = feedbackGuest(req.body?.code);
  if (auth.error) return res.status(auth.status).json({ error: auth.error, code: auth.code });
  const result = addFeedback({
    guestId: auth.guest.id,
    guestName: auth.guest.name,
    ratings: req.body?.ratings,
  });
  if (result.error) return res.status(400).json({ error: result.error });
  await commit();
  return res.status(201).json({ ok: true, id: result.entry.id });
}));

app.post('/api/songs/:id/vote', asyncHandler(async (req, res) => {
  const auth = guestFromPass(req.body?.code);
  if (auth.error) return res.status(auth.status).json({ error: auth.error });

  const delta = Number(req.body?.delta) < 0 ? -1 : 1;
  const song = bumpSongRequest(req.params.id, delta, auth.guest.name);
  if (!song) return res.status(404).json({ error: 'Song not found.' });
  if (song.error === 'not-requested') {
    return res.status(400).json({ error: 'You can only remove your own request.' });
  }
  await commit();
  return res.json({ song, songs: getSongs() });
}));

app.post('/api/payment-requests/mine', asyncHandler(async (req, res) => {
  const result = guestFromPass(req.body?.code);
  if (result.error) return res.status(result.status).json({ error: result.error });
  const requests = getPaymentRequests().filter((r) => r.guestId === result.guest.id);
  return res.json({ guest: { name: result.guest.name }, requests });
}));

app.post('/api/payment-requests', asyncHandler(async (req, res) => {
  const result = guestFromPass(req.body?.code);
  if (result.error) return res.status(result.status).json({ error: result.error });
  const { guest } = result;

  const itemId = cleanString(req.body?.itemId, 60);
  const quantity = Math.floor(Number(req.body?.quantity) || 0);
  const amount = Number(req.body?.amount);
  const note = cleanString(req.body?.note, 160);

  const item = getItems().find((entry) => entry.id === itemId);
  if (!item) return res.status(400).json({ error: 'Choose an item from the list.' });
  if (quantity < 1 || quantity > 999) return res.status(400).json({ error: 'Quantity must be at least 1.' });
  if (!Number.isFinite(amount) || amount < 0) return res.status(400).json({ error: 'Enter a valid amount.' });

  const pendingCount = getPaymentRequests().filter((r) => r.guestId === guest.id && r.status === 'pending').length;
  if (pendingCount >= 20) {
    return res.status(429).json({ error: 'Too many pending requests. Wait for the host to review them.' });
  }

  const request = createPaymentRequest({
    guestId: guest.id,
    guestName: guest.name,
    itemId: item.id,
    itemName: item.name,
    quantity,
    amount: Math.round(amount * 100) / 100,
    note,
  });
  await commit();
  const requests = getPaymentRequests().filter((r) => r.guestId === guest.id);
  return res.status(201).json({ request, requests });
}));

// Check a guest pass before booking. Only the holder of a valid pass can book.
app.post('/api/gaming/verify', asyncHandler(async (req, res) => {
  const result = guestFromPass(req.body?.code);
  const passCode = passCodeFrom(req.body?.code);
  if (result.error) return res.status(result.status).json({ error: result.error, passCode });
  return res.json({ guest: { name: result.guest.name }, passCode });
}));

app.post('/api/gaming/my-bookings', asyncHandler(async (req, res) => {
  const result = guestFromPass(req.body?.code);
  if (result.error) return res.status(result.status).json({ error: result.error });
  const bookings = getGamingBookings()
    .filter((b) => b.guestId === result.guest.id)
    .map(publicBooking);
  return res.json({
    guest: { name: result.guest.name },
    eventDate: getSettings().date,
    bookings,
  });
}));

app.post('/api/gaming/bookings', asyncHandler(async (req, res) => {
  const slot = cleanString(req.body?.slot, 5);
  const game = cleanString(req.body?.game, 60);

  if (!isValidGamingSlot(slot)) {
    return res.status(400).json({ error: 'Pick a valid time slot.' });
  }
  if (!game) return res.status(400).json({ error: 'Pick the game you want to play.' });

  const result = guestFromPass(req.body?.code);
  if (result.error) return res.status(result.status).json({ error: result.error });
  const { guest } = result;

  const booked = await bookGamingSlot({ slot, guestId: guest.id, name: guest.name, game });
  if (booked.conflict) {
    return res.status(409).json({
      error: 'That slot was just booked by someone else. Pick another time.',
      ...gamingPayload(),
    });
  }

  return res.status(201).json({
    booking: publicBooking(booked.booking),
    guest: { name: guest.name },
    ...gamingPayload(),
  });
}));

// A guest can cancel a booking they made with their own pass.
app.delete('/api/gaming/bookings/:id', asyncHandler(async (req, res) => {
  const result = guestFromPass(req.body?.code);
  if (result.error) return res.status(result.status).json({ error: result.error });
  const booking = findBookingById(req.params.id);
  if (!booking || booking.guestId !== result.guest.id) {
    return res.status(404).json({ error: 'Booking not found.' });
  }
  deleteGamingBooking(booking.id);
  logActivity({
    kind: 'gaming',
    outcome: 'info',
    guestId: result.guest.id,
    guestName: result.guest.name,
    message: `Gaming slot ${booking.slot} cancelled by ${result.guest.name}.`,
  });
  await commit();
  return res.json({ deleted: true, ...gamingPayload() });
}));

app.get('/api/event/calendar.ics', (req, res) => {
  const ics = buildIcs(getSettings(), originFor(req));
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="bbq-party.ics"');
  res.send(ics);
});

app.get('/api/pass/:token', asyncHandler(async (req, res, next) => {
  try {
    const guest = findGuestByToken(req.params.token);
    if (!guest) return res.status(404).json({ error: 'We could not find a pass with this code.' });
    if (guest.revokedAt) {
      return res.status(410).json({ error: 'This pass has been revoked. Please contact the event team.' });
    }

    const settings = getSettings();
    const qrDataUrl = await QRCode.toDataURL(buildQrPayload(guest, settings.eventName), {
      width: 520,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#1E2B24', light: '#FFFFFF' },
    });

    return res.json({
      guest: publicPass(guest),
      event: settings,
      qrDataUrl,
      imageUrl: `/api/pass/${guest.token}/png`,
      pdfUrl: `/api/pass/${guest.token}/png`,
    });
  } catch (error) {
    return next(error);
  }
}));

app.get('/api/pass/:token/png', asyncHandler(async (req, res, next) => {
  const guest = findGuestByToken(req.params.token);
  if (!guest) return res.status(404).json({ error: 'We could not find a pass with this code.' });
  if (guest.revokedAt) return res.status(410).json({ error: 'This pass has been revoked.' });

  try {
    const buffer = await renderPassPngBuffer(guest, getSettings());
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Disposition', `attachment; filename="${passFileName(guest)}"`);
    return res.send(buffer);
  } catch (error) {
    return next(error);
  }
}));

/* ----------------------------------- Auth ---------------------------------- */

app.post('/api/admin/login', asyncHandler(async (req, res) => {
  const ip = req.ip || 'unknown';
  if (loginRateLimited(ip)) {
    return res.status(429).json({ error: 'Too many attempts. Wait 10 minutes, then try again.' });
  }

  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
  if (!checkPasscode(passcode)) {
    recordFailedLogin(ip);
    return res.status(401).json({ error: 'That passcode is not correct.' });
  }

  clearFailedLogins(ip);
  issueSessionCookie(res);
  return res.json({ authenticated: true });
}));

app.post('/api/admin/logout', (req, res) => {
  clearSessionCookie(res);
  res.json({ authenticated: false });
});

app.get('/api/admin/session', (req, res) => {
  res.json({ authenticated: verifySessionCookie(req) });
});

/* ----------------------------------- Admin --------------------------------- */

app.use('/api/admin', requireAdmin);

app.get('/api/admin/overview', (req, res) => {
  const db = getDb();
  const origin = originFor(req);
  res.json({
    settings: getSettings(),
    stats: getStats(),
    recentActivity: db.activity.slice(0, 7),
    recentGuests: db.guests.slice(-5).reverse().map((guest) => adminGuest(guest, origin)),
    serverNow: new Date().toISOString(),
  });
});

app.get('/api/admin/guests', (req, res) => {
  const origin = originFor(req);
  const guests = [...getDb().guests].reverse().map((guest) => adminGuest(guest, origin));
  res.json({ guests, stats: getStats() });
});

app.post('/api/admin/guests', asyncHandler(async (req, res) => {
  const name = cleanString(req.body?.name, 80);
  const email = cleanEmail(req.body?.email);
  const phone = cleanString(req.body?.phone, 40);
  const note = cleanString(req.body?.note, 200);
  const duties = normalizeDuties(req.body?.duties !== undefined ? req.body.duties : req.body?.duty);

  if (!name) return res.status(400).json({ error: 'Guest name is required.' });
  if (!isValidEmail(email)) return res.status(400).json({ error: 'Email address looks invalid.' });

  const duplicate = duplicateGuestMessage(getDb().guests, email, phone);
  if (duplicate) return res.status(409).json({ error: duplicate });

  const guest = createGuest({ name, email, phone, note, duties });
  logActivity({
    kind: 'guest',
    outcome: 'info',
    guestId: guest.id,
    guestName: guest.name,
    message: 'Guest added and pass created.',
  });
  await commit();

  return res.status(201).json({ guest: adminGuest(guest, originFor(req)), stats: getStats() });
}));

// Email sending is local-only. In production these routes do not exist (404).
if (!MAIL_LOCAL_ONLY) {
  app.get('/api/admin/mail/status', (req, res) => {
    res.json({ ...mailStatus(), unlocked: hasValidMailUnlock(req) });
  });

  app.post('/api/admin/mail/unlock', asyncHandler(async (req, res) => {
    if (!hasMailPasscode()) {
      return res.status(503).json({ error: 'Set a mail passphrase in Event settings first.' });
    }
    const passphrase = typeof req.body?.passphrase === 'string' ? req.body.passphrase : '';
    const ip = req.ip || 'unknown';
    if (loginRateLimited(ip)) {
      return res.status(429).json({ error: 'Too many attempts. Wait 10 minutes, then try again.' });
    }
    if (!checkMailPassphrase(passphrase)) {
      recordFailedLogin(ip);
      return res.status(401).json({ error: 'That mail passphrase is not correct.' });
    }
    clearFailedLogins(ip);
    issueMailUnlockCookie(res);
    return res.json({ unlocked: true, configured: mailConfigured() });
  }));

  app.post('/api/admin/guests/:id/email-pass', requireMailUnlock, asyncHandler(async (req, res) => {
    const guest = findGuestById(req.params.id);
    if (!guest) return res.status(404).json({ error: 'Guest not found.' });
    if (guest.revokedAt) return res.status(410).json({ error: 'This pass has been revoked. It cannot be emailed.' });
    if (!guest.email) return res.status(400).json({ error: 'This guest has no email address.' });
    if (!mailConfigured()) {
      return res.status(503).json({ error: 'Mail settings are missing on the server. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and MAIL_FROM in your local .env file.' });
    }
    const settings = getSettings();
    const passUrl = passUrlFor(req, guest);
    const imageBuffer = await renderPassPngBuffer(guest, settings);
    await sendPassEmail({ guest, settings, passUrl, imageBuffer });
    const updated = markPassEmailed(guest.id);
    logActivity({ kind: 'email', outcome: 'info', guestId: guest.id, guestName: guest.name, message: `Pass emailed to ${guest.email}.` });
    await commit();
    return res.json({ sent: true, guest: adminGuest(updated || guest, originFor(req)), stats: getStats() });
  }));

  app.post('/api/admin/mail/send-all', requireMailUnlock, asyncHandler(async (req, res) => {
    if (!mailConfigured()) {
      return res.status(503).json({ error: 'Mail settings are missing on the server. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and MAIL_FROM in your local .env file.' });
    }
    const settings = getSettings();
    const origin = originFor(req);
    const targets = getDb().guests.filter((g) => !g.revokedAt && g.email);
    const results = { sent: 0, failed: 0, skippedNoEmail: getDb().guests.filter((g) => !g.revokedAt && !g.email).length, failures: [] };
    for (const guest of targets) {
      try {
        const passUrl = passUrlFor(req, guest);
        // eslint-disable-next-line no-await-in-loop
        const imageBuffer = await renderPassPngBuffer(guest, settings);
        // eslint-disable-next-line no-await-in-loop
        await sendPassEmail({ guest, settings, passUrl, imageBuffer });
        markPassEmailed(guest.id);
        results.sent += 1;
      } catch (error) {
        results.failed += 1;
        results.failures.push({ id: guest.id, name: guest.name, error: 'Could not send. Check the mail settings.' });
      }
    }
    if (results.sent > 0) {
      logActivity({ kind: 'email', outcome: 'info', message: `Emailed passes to ${results.sent} guest${results.sent === 1 ? '' : 's'}. ${results.failed} failed.` });
      await commit();
    }
    return res.json({ ...results, stats: getStats() });
  }));
}


app.post('/api/admin/guests/import', asyncHandler(async (req, res) => {
  const csv = typeof req.body?.csv === 'string' ? req.body.csv : '';
  if (!csv.trim()) return res.status(400).json({ error: 'Choose a CSV file or paste CSV text first.' });
  if (csv.length > 300000) return res.status(413).json({ error: 'That CSV is too large. Import 500 guests or fewer at a time.' });

  const parsed = csvToGuests(csv);
  if (parsed.error) return res.status(400).json({ error: parsed.error });

  const guests = getDb().guests;
  const seenEmails = new Set(guests.filter((guest) => guest.email).map((guest) => guest.email.toLowerCase()));
  const seenPhones = new Set(guests.filter((guest) => normalizePhoneKey(guest.phone).length >= 6).map((guest) => normalizePhoneKey(guest.phone)));
  const imported = [];
  const skipped = [...parsed.skipped];
  const MAX_IMPORT = 500;

  for (const candidate of parsed.guests) {
    if (imported.length >= MAX_IMPORT) {
      skipped.push({ row: '—', name: candidate.name, reason: 'Import limit of 500 guests reached' });
      continue;
    }
    const phoneKey = normalizePhoneKey(candidate.phone);
    if (candidate.email && seenEmails.has(candidate.email)) {
      skipped.push({ row: '—', name: candidate.name, reason: 'Email already has a pass' });
      continue;
    }
    if (phoneKey.length >= 6 && seenPhones.has(phoneKey)) {
      skipped.push({ row: '—', name: candidate.name, reason: 'Phone number already has a pass' });
      continue;
    }

    const guest = createGuest(candidate);
    imported.push(guest);
    if (candidate.email) seenEmails.add(candidate.email);
    if (phoneKey.length >= 6) seenPhones.add(phoneKey);
  }

  if (imported.length > 0) {
    logActivity({
      kind: 'guest',
      outcome: 'info',
      message: `Imported ${imported.length} guest${imported.length === 1 ? '' : 's'} from CSV. ${skipped.length} row${skipped.length === 1 ? '' : 's'} skipped.`,
    });
    await commit();
  }

  return res.json({
    importedCount: imported.length,
    skippedCount: skipped.length,
    imported: imported.map((guest) => ({ id: guest.id, name: guest.name })),
    skipped,
    stats: getStats(),
  });
}));

app.get('/api/admin/guests/export.csv', (req, res) => {
  const origin = originFor(req);
  const guests = getDb().guests;
  let csv = guestsToCsv(guests);
  // Replace the empty final column with each guest's pass link.
  const lines = csv.split('\r\n');
  if (lines.length > 1) {
    const rebuilt = [lines[0]];
    guests.forEach((guest, index) => {
      const line = lines[index + 1];
      if (line === undefined) return;
      rebuilt.push(line.endsWith(',') ? `${line}${escapeCsvValue(`${origin}/pass/${guest.token}`)}` : line);
    });
    csv = `${rebuilt.join('\r\n')}\r\n`;
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="bbq-guest-list.csv"');
  res.send(csv);
});

function escapeCsvValue(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

app.get('/api/admin/passes.zip', asyncHandler(async (req, res, next) => {
  const guests = getDb().guests.filter((guest) => !guest.revokedAt);
  try {
    const buffer = await renderPassesZipBuffer(guests, getSettings());
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="bbq-pass-images.zip"');
    return res.send(buffer);
  } catch (error) {
    return next(error);
  }
}));

async function updateGuest(req, res, next) {
  const guest = findGuestById(req.params.id);
  if (!guest) return res.status(404).json({ error: 'Guest not found.' });

  const changed = [];
  const now = new Date().toISOString();

  if (req.body?.name !== undefined) {
    const name = cleanString(req.body.name, 80);
    if (!name) return res.status(400).json({ error: 'Guest name is required.' });
    if (name !== guest.name) {
      guest.name = name;
      changed.push('name');
    }
  }

  const oldEmail = guest.email;
  let nextEmail = guest.email;
  let nextPhone = guest.phone;
  if (req.body?.email !== undefined) nextEmail = cleanEmail(req.body.email);
  if (req.body?.phone !== undefined) nextPhone = cleanString(req.body.phone, 40);
  if (!isValidEmail(nextEmail)) return res.status(400).json({ error: 'Email address looks invalid.' });
  if (nextEmail !== guest.email || nextPhone !== guest.phone) {
    const duplicate = duplicateGuestMessage(getDb().guests, nextEmail, nextPhone, guest.id);
    if (duplicate) return res.status(409).json({ error: duplicate });
    const emailChanged = nextEmail !== guest.email;
    guest.email = nextEmail;
    guest.phone = nextPhone;
    changed.push('contact details');
  }

  if (req.body?.note !== undefined) {
    const note = cleanString(req.body.note, 200);
    if (note !== guest.note) {
      guest.note = note;
      changed.push('note');
    }
  }

  if (req.body?.duties !== undefined || req.body?.duty !== undefined) {
    const nextDuties = normalizeDuties(req.body?.duties !== undefined ? req.body.duties : req.body?.duty);
    const nextDutyStr = nextDuties.join(', ');
    if (nextDutyStr !== (guest.duty || '')) {
      guest.duties = nextDuties;
      guest.duty = nextDutyStr;
      changed.push('duty');
    }
  }

  if (req.body?.revoked !== undefined) {
    const shouldRevoke = Boolean(req.body.revoked);
    if (shouldRevoke && !guest.revokedAt) {
      guest.revokedAt = now;
      logActivity({
        kind: 'pass',
        outcome: 'denied',
        guestId: guest.id,
        guestName: guest.name,
        message: 'Pass revoked. It can no longer enter.',
      });
    } else if (!shouldRevoke && guest.revokedAt) {
      guest.revokedAt = null;
      logActivity({
        kind: 'pass',
        outcome: 'info',
        guestId: guest.id,
        guestName: guest.name,
        message: 'Pass restored. It can be used at the gate again.',
      });
    }
  }

  if (changed.length > 0) {
    guest.updatedAt = now;
    logActivity({
      kind: 'guest',
      outcome: 'info',
      guestId: guest.id,
      guestName: guest.name,
      message: 'Guest details updated.',
    });
  }

  await syncDriveAccess(guest, { oldEmail });
  await commit();
  return res.json({ guest: adminGuest(guest, originFor(req)), stats: getStats() });
}

app.patch('/api/admin/guests/:id', asyncHandler(updateGuest));

app.delete('/api/admin/guests/:id', asyncHandler(async (req, res) => {
  const guest = findGuestById(req.params.id);
  if (!guest) return res.status(404).json({ error: 'Guest not found.' });

  await syncDriveAccess(guest, { remove: true });
  deleteGuest(guest.id);
  logActivity({
    kind: 'guest',
    outcome: 'info',
    guestId: guest.id,
    guestName: guest.name,
    message: 'Guest and pass deleted.',
  });
  await commit();
  res.json({ deleted: true, stats: getStats() });
}));

app.post('/api/admin/guests/:id/checkin', asyncHandler(async (req, res) => {
  const guest = findGuestById(req.params.id);
  if (!guest) return res.status(404).json({ error: 'Guest not found.' });
  if (guest.revokedAt) return res.status(409).json({ code: 'revoked', error: 'This pass is revoked. Restore the pass before check-in.' });
  if (guest.checkedInAt) {
    return res.status(409).json({ code: 'already_checked_in', checkedInAt: guest.checkedInAt, error: 'This guest is already checked in.' });
  }

  guest.checkedInAt = new Date().toISOString();
  guest.updatedAt = guest.checkedInAt;
  const entry = logActivity({
    kind: 'manual',
    outcome: 'admitted',
    guestId: guest.id,
    guestName: guest.name,
    message: 'Admitted by manual check-in.',
  });
  await commit();
  res.json({ guest: adminGuest(guest, originFor(req)), admitted: true, checkedInAt: guest.checkedInAt, activity: entry, stats: getStats() });
}));

app.post('/api/admin/guests/:id/undo-checkin', asyncHandler(async (req, res) => {
  const guest = findGuestById(req.params.id);
  if (!guest) return res.status(404).json({ error: 'Guest not found.' });
  if (!guest.checkedInAt) return res.status(400).json({ error: 'This guest is not checked in.' });

  guest.checkedInAt = null;
  guest.checkedOutAt = null;
  guest.updatedAt = new Date().toISOString();
  logActivity({
    kind: 'manual',
    outcome: 'info',
    guestId: guest.id,
    guestName: guest.name,
    message: 'Check-in undone. Pass is waiting again.',
  });
  await commit();
  res.json({ guest: adminGuest(guest, originFor(req)), stats: getStats() });
}));

app.post('/api/admin/guests/:id/checkout', asyncHandler(async (req, res) => {
  const guest = findGuestById(req.params.id);
  if (!guest) return res.status(404).json({ error: 'Guest not found.' });
  if (guest.revokedAt) return res.status(409).json({ error: 'This pass is revoked.' });
  if (!guest.checkedInAt) return res.status(400).json({ error: 'This guest has not checked in yet.' });
  if (guest.checkedOutAt) {
    return res.status(409).json({ error: 'This guest is already checked out.', checkedOutAt: guest.checkedOutAt });
  }

  guest.checkedOutAt = new Date().toISOString();
  guest.updatedAt = guest.checkedOutAt;
  const entry = logActivity({
    kind: 'manual',
    outcome: 'info',
    guestId: guest.id,
    guestName: guest.name,
    message: 'Checked out.',
  });
  await commit();
  res.json({ guest: adminGuest(guest, originFor(req)), checkedOutAt: guest.checkedOutAt, activity: entry, stats: getStats() });
}));

app.post('/api/admin/scan', asyncHandler(async (req, res) => {
  const raw = typeof req.body?.payload === 'string' ? req.body.payload : '';
  const parsed = parseScanPayload(raw);
  const guest = parsed.token ? findGuestByToken(parsed.token) : null;
  const eventName = getSettings().eventName;

  if (!guest) {
    const preview = previewPayload(raw);
    logActivity({
      kind: 'scan',
      outcome: 'denied',
      message: preview ? `Invalid pass scanned: "${preview}"` : 'Invalid or empty pass scanned.',
    });
    await commit();
    return res.json({
      result: 'invalid',
      admitted: false,
      message: 'Invalid pass. No guest matches this code. Deny entry.',
      stats: getStats(),
    });
  }

  if (guest.revokedAt) {
    const entry = logActivity({
      kind: 'scan',
      outcome: 'denied',
      guestId: guest.id,
      guestName: guest.name,
      message: 'Pass is revoked. Entry denied.',
    });
    await commit();
    return res.json({
      result: 'revoked',
      admitted: false,
      guest: publicPass(guest),
      message: 'This pass was revoked. Deny entry.',
      activity: entry,
      stats: getStats(),
    });
  }

  if (guest.checkedInAt) {
    const entry = logActivity({
      kind: 'scan',
      outcome: 'denied',
      guestId: guest.id,
      guestName: guest.name,
      message: 'Pass already used. Entry denied.',
    });
    await commit();
    return res.json({
      result: 'already_checked_in',
      admitted: false,
      guest: publicPass(guest),
      checkedInAt: guest.checkedInAt,
      message: 'This pass was already scanned. Do not admit again.',
      activity: entry,
      stats: getStats(),
    });
  }

  guest.checkedInAt = new Date().toISOString();
  guest.updatedAt = guest.checkedInAt;
  const entry = logActivity({
    kind: 'scan',
    outcome: 'admitted',
    guestId: guest.id,
    guestName: guest.name,
    message: `${eventName}: admitted at the gate.`,
  });
  await commit();
  return res.json({
    result: 'admitted',
    admitted: true,
    guest: publicPass(guest),
    checkedInAt: guest.checkedInAt,
    message: 'Valid pass. Welcome in!',
    activity: entry,
    stats: getStats(),
  });
}));

app.get('/api/admin/activity', (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 250, 1), 1000);
  const outcome = req.query.outcome;
  let entries = getDb().activity;
  if (outcome === 'admitted' || outcome === 'denied' || outcome === 'info') {
    entries = entries.filter((entry) => entry.outcome === outcome);
  }
  res.json({ activity: entries.slice(0, limit), total: getDb().activity.length });
});

app.delete('/api/admin/activity/:id', asyncHandler(async (req, res) => {
  const removed = deleteActivityEntry(req.params.id);
  if (!removed) return res.status(404).json({ error: 'Activity record not found.' });
  await commit();
  res.json({ ok: true, stats: getStats() });
}));

app.delete('/api/admin/gaming/:id', asyncHandler(async (req, res) => {
  const booking = findBookingById(req.params.id);
  if (!booking) return res.status(404).json({ error: 'Booking not found.' });
  deleteGamingBooking(booking.id);
  logActivity({
    kind: 'gaming',
    outcome: 'info',
    message: `Gaming slot ${booking.slot} (${booking.name}) was freed.`,
  });
  await commit();
  res.json({ deleted: true, ...gamingPayload() });
}));

app.get('/api/admin/games', (req, res) => {
  res.json({ games: getGames() });
});

app.post('/api/admin/games', asyncHandler(async (req, res) => {
  const title = cleanString(req.body?.title, 60);
  const tag = cleanString(req.body?.tag, 40) || 'Game';
  const rawImage = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
  if (!title) return res.status(400).json({ error: 'Game name is required.' });
  if (rawImage && !/^https?:\/\/[^\s]+$/i.test(rawImage) && !/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(rawImage)) {
    return res.status(400).json({ error: 'Thumbnail must be an image upload or http(s) URL.' });
  }
  if (rawImage.length > 700000) {
    return res.status(413).json({ error: 'Thumbnail is too large. Use a smaller image.' });
  }

  const game = createGame({ title, tag, imageUrl: rawImage });
  logActivity({ kind: 'gaming', outcome: 'info', message: `Added game: ${game.title}.` });
  await commit();
  return res.status(201).json({ game, games: getGames() });
}));

app.patch('/api/admin/games/:id', asyncHandler(async (req, res) => {
  const title = cleanString(req.body?.title, 60);
  const tag = cleanString(req.body?.tag, 40) || 'Game';
  const rawImage = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
  if (!title) return res.status(400).json({ error: 'Game name is required.' });
  if (rawImage && !/^https?:\/\/[^\s]+$/i.test(rawImage) && !/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(rawImage)) {
    return res.status(400).json({ error: 'Thumbnail must be an image upload or http(s) URL.' });
  }
  if (rawImage.length > 700000) {
    return res.status(413).json({ error: 'Thumbnail is too large. Use a smaller image.' });
  }

  const game = updateGame(req.params.id, { title, tag, imageUrl: rawImage });
  if (!game) return res.status(404).json({ error: 'Game not found.' });
  logActivity({ kind: 'gaming', outcome: 'info', message: `Updated game: ${game.title}.` });
  await commit();
  return res.json({ game, games: getGames() });
}));

app.delete('/api/admin/games/:id', asyncHandler(async (req, res) => {
  const removed = deleteGame(req.params.id);
  if (!removed) return res.status(404).json({ error: 'Game not found.' });
  logActivity({ kind: 'gaming', outcome: 'info', message: `Removed game: ${removed.title}.` });
  await commit();
  return res.json({ deleted: true, games: getGames() });
}));

app.get('/api/admin/items', (req, res) => {
  res.json({ items: getItems() });
});

app.post('/api/admin/items', asyncHandler(async (req, res) => {
  const name = cleanString(req.body?.name, 80);
  const category = cleanString(req.body?.category, 40) || 'BBQ';
  const unit = cleanString(req.body?.unit, 24) || 'unit';
  const rawImage = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
  if (!name) return res.status(400).json({ error: 'Item name is required.' });
  if (rawImage && !/^https?:\/\/[^\s]+$/i.test(rawImage) && !/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(rawImage)) {
    return res.status(400).json({ error: 'Photo must be an image upload or http(s) URL.' });
  }
  if (rawImage.length > 700000) {
    return res.status(413).json({ error: 'Photo is too large. Use a smaller image.' });
  }

  const item = createItem({ name, category, unit, imageUrl: rawImage });
  logActivity({
    kind: 'item',
    outcome: 'info',
    message: `Added BBQ item: ${item.name}.`,
  });
  await commit();
  return res.status(201).json({ item, items: getItems() });
}));

app.delete('/api/admin/items/:id', asyncHandler(async (req, res) => {
  const removed = deleteItem(req.params.id);
  if (!removed) return res.status(404).json({ error: 'Item not found.' });
  logActivity({
    kind: 'item',
    outcome: 'info',
    message: `Removed BBQ item: ${removed.name}.`,
  });
  await commit();
  return res.json({ deleted: true, items: getItems() });
}));

app.patch('/api/admin/items/:id', asyncHandler(async (req, res) => {
  const name = cleanString(req.body?.name, 80);
  const category = cleanString(req.body?.category, 40) || 'BBQ';
  const unit = cleanString(req.body?.unit, 24) || 'unit';
  const rawImage = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
  if (!name) return res.status(400).json({ error: 'Item name is required.' });
  if (rawImage && !/^https?:\/\/[^\s]+$/i.test(rawImage) && !/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(rawImage)) {
    return res.status(400).json({ error: 'Photo must be an image upload or http(s) URL.' });
  }
  if (rawImage.length > 700000) {
    return res.status(413).json({ error: 'Photo is too large. Use a smaller image.' });
  }

  const item = updateItem(req.params.id, { name, category, unit, imageUrl: rawImage });
  if (!item) return res.status(404).json({ error: 'Item not found.' });
  logActivity({
    kind: 'item',
    outcome: 'info',
    message: `Updated BBQ item: ${item.name}.`,
  });
  await commit();
  return res.json({ item, items: getItems() });
}));

app.post('/api/admin/items/:id/vote', asyncHandler(async (req, res) => {
  const delta = Number(req.body?.delta) < 0 ? -1 : 1;
  const item = voteItem(req.params.id, delta);
  if (!item) return res.status(404).json({ error: 'Item not found.' });
  await commit();
  return res.json({ item, items: getItems() });
}));

app.get('/api/admin/songs', (req, res) => {
  res.json({ songs: getSongs() });
});

app.delete('/api/admin/songs/:id', asyncHandler(async (req, res) => {
  const removed = deleteSong(req.params.id);
  if (!removed) return res.status(404).json({ error: 'Song not found.' });
  logActivity({ kind: 'song', outcome: 'info', message: `Removed song request: ${removed.title}.` });
  await commit();
  return res.json({ deleted: true, songs: getSongs() });
}));

function csvCell(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

app.get('/api/admin/feedback', (req, res) => {
  res.json({
    responses: getFeedback(),
    categories: FEEDBACK_CATEGORIES,
    ratings: FEEDBACK_RATINGS,
  });
});

app.get('/api/admin/feedback/export.csv', (req, res) => {
  const labelOf = (key) => FEEDBACK_RATINGS.find((r) => r.key === key)?.label || '';
  const header = ['Submitted at', 'Guest', ...FEEDBACK_CATEGORIES.map((c) => c.label)];
  const rows = getFeedback().map((entry) => [
    entry.createdAt,
    entry.guestName || '',
    ...FEEDBACK_CATEGORIES.map((c) => labelOf(entry.ratings?.[c.key])),
  ]);
  const csv = `\uFEFF${[header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="bbq-event-feedback.csv"');
  res.send(csv);
});

app.get('/api/admin/payments', (req, res) => {
  const guests = getDb().guests.filter((g) => !g.revokedAt).map((g) => ({ id: g.id, name: g.name }));
  res.json({
    payments: getPayments(),
    paymentRequests: getPaymentRequests(),
    guests,
    items: getItems(),
  });
});

app.post('/api/admin/payment-requests/:id/approve', asyncHandler(async (req, res) => {
  const existing = getPaymentRequests().find((r) => r.id === req.params.id);
  if (!existing) return res.status(404).json({ error: 'Request not found.' });
  if (existing.status !== 'pending') return res.status(409).json({ error: 'This request was already reviewed.' });

  reviewPaymentRequest(existing.id, 'approved');
  createPayment({
    guestId: existing.guestId,
    guestName: existing.guestName,
    itemId: existing.itemId,
    itemName: existing.itemName,
    quantity: existing.quantity,
    amount: existing.amount,
    note: existing.note,
  });
  logActivity({
    kind: 'payment',
    outcome: 'info',
    guestId: existing.guestId,
    guestName: existing.guestName,
    message: `Approved ${existing.guestName}'s purchase: ${existing.quantity}x ${existing.itemName} (₹${existing.amount}).`,
  });
  await commit();
  return res.json({ payments: getPayments(), paymentRequests: getPaymentRequests() });
}));

app.post('/api/admin/payment-requests/:id/reject', asyncHandler(async (req, res) => {
  const existing = getPaymentRequests().find((r) => r.id === req.params.id);
  if (!existing) return res.status(404).json({ error: 'Request not found.' });
  if (existing.status !== 'pending') return res.status(409).json({ error: 'This request was already reviewed.' });

  reviewPaymentRequest(existing.id, 'rejected');
  logActivity({
    kind: 'payment',
    outcome: 'info',
    guestId: existing.guestId,
    guestName: existing.guestName,
    message: `Rejected ${existing.guestName}'s purchase: ${existing.quantity}x ${existing.itemName} (₹${existing.amount}).`,
  });
  await commit();
  return res.json({ paymentRequests: getPaymentRequests() });
}));

app.post('/api/admin/payments', asyncHandler(async (req, res) => {
  const guestId = cleanString(req.body?.guestId, 40);
  const itemId = cleanString(req.body?.itemId, 60);
  const quantity = Math.floor(Number(req.body?.quantity) || 0);
  const amount = Number(req.body?.amount);
  const note = cleanString(req.body?.note, 160);

  const guest = findGuestById(guestId);
  if (!guest) return res.status(400).json({ error: 'Choose a valid guest from the list.' });
  const item = getItems().find((entry) => entry.id === itemId);
  if (!item) return res.status(400).json({ error: 'Choose an item from the list.' });
  if (quantity < 1 || quantity > 999) return res.status(400).json({ error: 'Quantity must be at least 1.' });
  if (!Number.isFinite(amount) || amount < 0) return res.status(400).json({ error: 'Enter a valid amount.' });

  const payment = createPayment({
    guestId: guest.id,
    guestName: guest.name,
    itemId: item.id,
    itemName: item.name,
    quantity,
    amount: Math.round(amount * 100) / 100,
    note,
  });
  logActivity({
    kind: 'payment',
    outcome: 'info',
    guestId: guest.id,
    guestName: guest.name,
    message: `${guest.name} logged ${quantity}x ${item.name} (₹${payment.amount}).`,
  });
  await commit();
  return res.status(201).json({ payment, payments: getPayments() });
}));

app.patch('/api/admin/payments/:id', asyncHandler(async (req, res) => {
  const guestId = cleanString(req.body?.guestId, 40);
  const itemId = cleanString(req.body?.itemId, 60);
  const quantity = Math.floor(Number(req.body?.quantity) || 0);
  const amount = Number(req.body?.amount);
  const note = cleanString(req.body?.note, 160);

  const guest = findGuestById(guestId);
  if (!guest) return res.status(400).json({ error: 'Choose a valid guest from the list.' });
  const item = getItems().find((entry) => entry.id === itemId);
  if (!item) return res.status(400).json({ error: 'Choose an item from the list.' });
  if (quantity < 1 || quantity > 999) return res.status(400).json({ error: 'Quantity must be at least 1.' });
  if (!Number.isFinite(amount) || amount < 0) return res.status(400).json({ error: 'Enter a valid amount.' });

  const payment = updatePayment(req.params.id, {
    guestId: guest.id,
    guestName: guest.name,
    itemId: item.id,
    itemName: item.name,
    quantity,
    amount: Math.round(amount * 100) / 100,
    note,
  });
  if (!payment) return res.status(404).json({ error: 'Payment not found.' });
  logActivity({
    kind: 'payment',
    outcome: 'info',
    guestId: guest.id,
    guestName: guest.name,
    message: `Updated ${guest.name}'s purchase: ${quantity}x ${item.name} (₹${payment.amount}).`,
  });
  await commit();
  return res.json({ payment, payments: getPayments() });
}));

app.delete('/api/admin/payments/:id', asyncHandler(async (req, res) => {
  const removed = deletePayment(req.params.id);
  if (!removed) return res.status(404).json({ error: 'Payment not found.' });
  const dbState = getDb();
  if (Array.isArray(dbState.paymentRequests)) {
    const reqIdx = dbState.paymentRequests.findIndex(
      (r) =>
        r.status === 'approved' &&
        r.guestId === removed.guestId &&
        r.itemId === removed.itemId &&
        r.quantity === removed.quantity &&
        r.amount === removed.amount
    );
    if (reqIdx !== -1) dbState.paymentRequests.splice(reqIdx, 1);
  }
  logActivity({
    kind: 'payment',
    outcome: 'info',
    guestId: removed.guestId || null,
    guestName: removed.guestName || '',
    message: `Removed payment: ${removed.quantity}x ${removed.itemName} (₹${removed.amount}).`,
  });
  await commit();
  return res.json({ deleted: true, payments: getPayments() });
}));

app.get('/api/admin/settings', (req, res) => {
  res.json({ settings: getSettings() });
});

app.put('/api/admin/settings', asyncHandler(async (req, res) => {
  const result = validateSettings(req.body || {});
  if (result.error) return res.status(400).json({ error: result.error });

  const before = JSON.stringify(getSettings());
  const after = JSON.stringify(result.settings);
  saveSettings(result.settings);
  if (before !== after) {
    logActivity({ kind: 'settings', outcome: 'info', message: 'Event details updated.' });
  }
  await commit();
  return res.json({ settings: getSettings() });
}));

app.post('/api/admin/passcode', asyncHandler(async (req, res) => {
  const ip = req.ip || 'unknown';
  if (loginRateLimited(ip)) {
    return res.status(429).json({ error: 'Too many attempts. Wait 10 minutes, then try again.' });
  }
  const currentPasscode = typeof req.body?.currentPasscode === 'string' ? req.body.currentPasscode : '';
  const newPasscode = typeof req.body?.newPasscode === 'string' ? req.body.newPasscode.trim() : '';
  if (!checkPasscode(currentPasscode)) {
    recordFailedLogin(ip);
    return res.status(401).json({ error: 'Your current passcode is not correct.' });
  }
  clearFailedLogins(ip);
  if (newPasscode.length < 8) {
    return res.status(400).json({ error: 'The new passcode must be at least 8 characters.' });
  }
  if (newPasscode.length > 200) {
    return res.status(400).json({ error: 'The new passcode is too long.' });
  }
  setPasscodeHash(makePasscodeHash(newPasscode));
  await commit();
  issueSessionCookie(res);
  return res.json({ ok: true, customPasscode: hasCustomPasscode() });
}));

if (!MAIL_LOCAL_ONLY) {
  app.post('/api/admin/mail-passphrase', asyncHandler(async (req, res) => {
    const ip = req.ip || 'unknown';
    if (loginRateLimited(ip)) {
      return res.status(429).json({ error: 'Too many attempts. Wait 10 minutes, then try again.' });
    }
    const current = typeof req.body?.currentPassphrase === 'string' ? req.body.currentPassphrase : '';
    const next = typeof req.body?.newPassphrase === 'string' ? req.body.newPassphrase.trim() : '';
    // First setup: no mail passphrase yet. The admin session alone is enough.
    if (getMailPasscodeHash() || process.env.MAIL_PASSPHRASE) {
      if (!checkMailPassphrase(current)) {
        recordFailedLogin(ip);
        return res.status(401).json({ error: 'Your current mail passphrase is not correct.' });
      }
    }
    clearFailedLogins(ip);
    if (next.length < 8) {
      return res.status(400).json({ error: 'The new mail passphrase must be at least 8 characters.' });
    }
    if (next.length > 200) {
      return res.status(400).json({ error: 'The new mail passphrase is too long.' });
    }
    setMailPasscodeHash(makePasscodeHash(next));
    await commit();
    issueMailUnlockCookie(res);
    return res.json({ ok: true, hasPassphrase: true, configured: mailConfigured() });
  }));
}


app.post('/api/admin/clear-database', asyncHandler(async (req, res) => {
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
  if (!checkPasscode(passcode)) {
    return res.status(401).json({ error: 'That passcode is not correct. Nothing was cleared.' });
  }
  const removed = clearDatabase();
  logActivity({ kind: 'settings', outcome: 'info', message: 'Database cleared. All guests and activity were removed.' });
  await commit();
  issueSessionCookie(res);
  return res.json({ ok: true, removedGuests: removed.guests, removedActivity: removed.activity });
}));

/* ------------------------------ Photo wall ------------------------------ */

// Single place that decides whether a guest should have Google Drive upload
// access, and grants or revokes it accordingly. Call this after any change
// to a guest's status, email, or deletion. oldEmail is the previous email
// when it changed. remove forces revoke (used on delete).
// In-memory cache of emails that already have Drive writer access.
// Cleared on server restart, so the first check after restart re-grants.
const grantedEmails = new Set();

async function syncDriveAccess(guest, { oldEmail = null, remove = false } = {}) {
  if (oldEmail && oldEmail !== guest.email) {
    grantedEmails.delete(String(oldEmail).trim().toLowerCase());
    try {
      await revokeDriveAccess(oldEmail);
    } catch (err) {
      console.warn('Drive access revoke failed:', err.message);
    }
  }
  if (!guest.email) return;
  const email = String(guest.email).trim().toLowerCase();
  const eligible = !remove && !guest.revokedAt;
  if (!eligible) {
    grantedEmails.delete(email);
    try {
      await revokeDriveAccess(guest.email);
    } catch (err) {
      console.warn('Drive access revoke failed:', err.message);
    }
    return;
  }
  // Skip the Google call if access was already granted.
  if (grantedEmails.has(email)) return;
  try {
    const ok = await grantDriveAccess(guest.email);
    if (ok) grantedEmails.add(email);
  } catch (err) {
    console.warn('Drive access grant failed:', err.message);
  }
}


app.post('/api/photos/verify', asyncHandler(async (req, res) => {
  const passCode = passCodeFrom(req.body?.code);
  if (!passCode) {
    return res.status(400).json({ error: 'Enter your guest pass code.', code: 'code-required', passCode: '' });
  }
  const guest = findGuestByToken(passCode);
  if (!guest) {
    return res.status(404).json({ error: 'We could not find a pass with this code. Check the code on your pass.', code: 'not-found', passCode });
  }
  if (guest.revokedAt) {
    return res.status(403).json({ error: 'This pass was cancelled. Ask the host to restore it.', code: 'revoked', passCode });
  }

  await syncDriveAccess(guest);

  return res.json({
    guest: { name: guest.name },
    passCode,
    uploadUrl: getDriveFolderUrl(),
  });
}));

app.get('/api/photos', asyncHandler(async (req, res) => {
  if (!isDriveConfigured()) {
    return res.status(503).json({ error: 'The photo wall is not set up yet.' });
  }
  const pageSize = Math.min(48, Math.max(1, Number(req.query.pageSize) || 24));
  const pageToken = cleanString(req.query.pageToken, 2000);
  try {
    const data = await listPhotos({ pageSize, pageToken });
    data.photos = data.photos.filter((photo) => photo.mimeType !== 'image/svg+xml');
    const guestsByEmail = new Map(
      (getDb().guests || [])
        .filter((guest) => guest.email)
        .map((guest) => [String(guest.email).trim().toLowerCase(), guest.name])
    );
    data.photos = data.photos.map((photo) => {
      if (photo.uploader) return photo;
      const name = guestsByEmail.get(String(photo.ownerEmail || '').trim().toLowerCase());
      return name ? { ...photo, uploader: name } : photo;
    });
    return res.json(data);
  } catch (err) {
    return res.status(err.status || 502).json({ error: err.message || 'Could not load photos.' });
  }
}));

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

/* ------------------------------- Static build ------------------------------ */

if (isProduction) {
  const dist = path.join(ROOT, 'dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      return res.sendFile(path.join(dist, 'index.html'));
    });
  }
}

// eslint-disable-next-line no-unused-vars
app.use((error, req, res, next) => {
  console.error(error);
  if (res.headersSent) return res.end();
  if (error?.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large.' });
  return res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
});

initStore()
  .then(async () => {
    app.listen(PORT, HOST, () => {
      if (isUsingDefaultPasscode()) {
        console.warn('No admin passcode is set. Set one before you use the site.');
      }
    });
  })
  .catch((error) => {
    console.error('Could not start the server.', error.message);
    process.exit(1);
  });
