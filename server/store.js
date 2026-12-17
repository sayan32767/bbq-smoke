import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
const DATA_FILE = path.join(DATA_DIR, 'db.json');
const DATABASE_URL = process.env.DATABASE_URL || '';
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
// failClosed: Postgres was requested (DATABASE_URL set) and is required.
// In production this is always true. In dev/test it is true only when
// DATABASE_URL is set, so a broken Postgres cannot silently lose data
// to the local file. The file is used only when DATABASE_URL is empty.
const failClosed = Boolean(DATABASE_URL);

export const DEFAULT_SETTINGS = {
  eventName: 'Smoke & Sizzle BBQ',
  tagline: 'Good food and cold drinks.',
  description:
    'A barbecue with friends, fresh off the grill. Bring your personal pass and come hungry.',
  hostName: '',
  date: '2026-12-20',
  startTime: '08:00',
  endTime: '21:00',
  venueName: '15, Nalta Barobari Ln',
  address: 'Nalta, Rajbari, Dum Dum, Kolkata, West Bengal 700028',
  // Ask the guest to open the map link from the email or event page.
  locationUrl: 'https://www.google.com/maps/search/?api=1&query=15%2C+Nalta+Barobari+Ln%2C+Nalta%2C+Rajbari%2C+Dum+Dum%2C+Kolkata%2C+West+Bengal+700028',
  dressCode: 'Come as you are.',
  rsvpContact: '',
  passNote: 'One pass per guest. One scan only. No pass, no entry.',
};

// Gaming PC slots: one hour each, from 10:00 to 17:00.
export const GAMING_SLOTS = ['10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00'];

// Event feedback: fixed categories and fixed rating choices.
export const FEEDBACK_CATEGORIES = [
  { key: 'overall', label: 'Overall experience' },
  { key: 'food', label: 'Food' },
  { key: 'service', label: 'Service' },
  { key: 'gaming', label: 'Gaming' },
  { key: 'songs', label: 'Songs' },
  { key: 'drinks', label: 'Drinks' },
  { key: 'venue', label: 'Venue' },
];

export const FEEDBACK_RATINGS = [
  { key: 'very_positive', label: 'Very positive' },
  { key: 'positive', label: 'Positive' },
  { key: 'neutral', label: 'Neutral' },
  { key: 'negative', label: 'Negative' },
  { key: 'very_negative', label: 'Very negative' },
];

export const DEFAULT_GAMES = [
  { id: 'ea-fc-26', title: 'EA FC 26', tag: 'Football', imageUrl: '', bg: 'linear-gradient(160deg, #0b3d24, #0f7a45)', updatedAt: null },
  { id: 'valorant', title: 'Valorant', tag: 'Tactical shooter', imageUrl: '', bg: 'linear-gradient(160deg, #2a0d1c, #b3263a)', updatedAt: null },
  { id: 'gta-v', title: 'GTA V', tag: 'Open world', imageUrl: '', bg: 'linear-gradient(160deg, #2b1a4a, #b83b6b 55%, #ff9d4d)', updatedAt: null },
  { id: 'tekken-8', title: 'Tekken 8', tag: 'Fighting', imageUrl: '', bg: 'linear-gradient(160deg, #1c1c24, #8c1c1c 60%, #ff6b2c)', updatedAt: null },
  { id: 'mortal-kombat-1', title: 'Mortal Kombat 1', tag: 'Fighting', imageUrl: '', bg: 'linear-gradient(160deg, #0d1f16, #1e6d3c 55%, #e0b13c)', updatedAt: null },
  { id: 'counter-strike-2', title: 'Counter-Strike 2', tag: 'Tactical shooter', imageUrl: '', bg: 'linear-gradient(160deg, #17202b, #3d556e 55%, #f0a33b)', updatedAt: null },
  { id: 'asphalt-9', title: 'Asphalt 9', tag: 'Racing', imageUrl: '', bg: 'linear-gradient(160deg, #150a2e, #5b2bc9 55%, #2ad4ff)', updatedAt: null },
];

export const DEFAULT_BBQ_ITEMS = [
  { id: 'chicken-skewers', name: 'Chicken & Skewers', category: 'Protein', unit: 'kg', votes: 0, updatedAt: null },
  { id: 'paneer-veggies', name: 'Paneer & Bell Peppers', category: 'Veg', unit: 'pack', votes: 0, updatedAt: null },
  { id: 'charcoal-firestarters', name: 'Charcoal & Firestarters', category: 'Grill', unit: 'bag', votes: 0, updatedAt: null },
  { id: 'marinade-spices', name: 'Marinade & Spices', category: 'Prep', unit: 'set', votes: 0, updatedAt: null },
  { id: 'bbq-sauces', name: 'BBQ Sauce & Dips', category: 'Condiments', unit: 'bottle', votes: 0, updatedAt: null },
  { id: 'butter-oil', name: 'Butter & Basting Oil', category: 'Prep', unit: 'pack', votes: 0, updatedAt: null },
  { id: 'cold-drinks-ice', name: 'Cold Drinks & Ice', category: 'Drinks', unit: 'pack', votes: 0, updatedAt: null },
  { id: 'buns-sides', name: 'Buns, Corn & Sides', category: 'Sides', unit: 'pack', votes: 0, updatedAt: null },
  { id: 'skewers-foil', name: 'Metal Skewers & Foil', category: 'Grill', unit: 'pack', votes: 0, updatedAt: null },
  { id: 'plates-napkins', name: 'Plates, Cups & Napkins', category: 'Supplies', unit: 'pack', votes: 0, updatedAt: null },
];

export function isValidGamingSlot(slot) {
  return GAMING_SLOTS.includes(slot);
}

function emptyDb() {
  return {
    version: 1,
    settings: { ...DEFAULT_SETTINGS },
    guests: [],
    activity: [],
    gaming: { bookings: [] },
    games: DEFAULT_GAMES.map((g) => ({ ...g })),
    items: DEFAULT_BBQ_ITEMS.map((item) => ({ ...item })),
    payments: [],
    paymentRequests: [],
    songs: [],
    feedback: [],
    counters: { nextGuest: 1 },
    admin: { passcodeHash: '', sessionVersion: 0, mailPasscodeHash: '', mailVersion: 0 },
  };
}

export function normalizeDuties(raw) {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(',')
      : [];
  const seen = new Set();
  const out = [];
  for (const entry of list) {
    const cleaned = String(entry || '').trim().slice(0, 40);
    if (!cleaned) continue;
    const formatted = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    const key = formatted.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(formatted);
    if (out.length >= 12) break;
  }
  return out;
}

function normalizeGuest(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const duties = normalizeDuties(Array.isArray(raw.duties) && raw.duties.length > 0 ? raw.duties : raw.duty);
  return {
    ...raw,
    duties,
    duty: duties.join(', '),
    checkedOutAt: typeof raw.checkedOutAt === 'string' ? raw.checkedOutAt : null,
  };
}

function normalizeBooking(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.id !== 'string' || !isValidGamingSlot(raw.slot)) return null;
  return {
    id: raw.id,
    slot: raw.slot,
    guestId: typeof raw.guestId === 'string' ? raw.guestId : null,
    name: typeof raw.name === 'string' ? raw.name : '',
    game: typeof raw.game === 'string' ? raw.game : '',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date(0).toISOString(),
  };
}

function normalizeItem(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string') return null;
  return {
    id: raw.id,
    name: typeof raw.name === 'string' ? raw.name : raw.id,
    category: typeof raw.category === 'string' ? raw.category : 'BBQ',
    unit: typeof raw.unit === 'string' ? raw.unit : 'unit',
    imageUrl: typeof raw.imageUrl === 'string' ? raw.imageUrl : '',
    votes: Number.isFinite(Number(raw.votes)) ? Math.max(0, Math.floor(Number(raw.votes))) : 0,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
  };
}

function normalizeItems(rawItems) {
  if (!Array.isArray(rawItems)) {
    return DEFAULT_BBQ_ITEMS.map((def) => ({ ...def, imageUrl: '' }));
  }
  const byId = new Map();
  for (const raw of rawItems) {
    const item = normalizeItem(raw);
    if (item) byId.set(item.id, item);
  }
  return Array.from(byId.values());
}

function normalizePayment(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string') return null;
  return {
    id: raw.id,
    guestId: typeof raw.guestId === 'string' ? raw.guestId : '',
    guestName: typeof raw.guestName === 'string' ? raw.guestName : '',
    itemId: typeof raw.itemId === 'string' ? raw.itemId : '',
    itemName: typeof raw.itemName === 'string' ? raw.itemName : '',
    quantity: Number.isFinite(Number(raw.quantity)) ? Math.max(1, Math.floor(Number(raw.quantity))) : 1,
    amount: Number.isFinite(Number(raw.amount)) ? Math.max(0, Number(raw.amount)) : 0,
    note: typeof raw.note === 'string' ? raw.note : '',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date(0).toISOString(),
  };
}

function normalizeGame(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string') return null;
  return {
    id: raw.id,
    title: typeof raw.title === 'string' ? raw.title : raw.id,
    tag: typeof raw.tag === 'string' ? raw.tag : 'Game',
    imageUrl: typeof raw.imageUrl === 'string' ? raw.imageUrl : '',
    bg: typeof raw.bg === 'string' ? raw.bg : 'linear-gradient(160deg, #1c1c24, #3d556e)',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
  };
}

function normalizeGames(rawGames) {
  if (!Array.isArray(rawGames)) {
    return DEFAULT_GAMES.map((g) => ({ ...g }));
  }
  const byId = new Map();
  for (const raw of rawGames) {
    const g = normalizeGame(raw);
    if (g) byId.set(g.id, g);
  }
  return Array.from(byId.values());
}

function normalizePaymentRequest(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string') return null;
  const status = raw.status === 'approved' || raw.status === 'rejected' ? raw.status : 'pending';
  return {
    id: raw.id,
    guestId: typeof raw.guestId === 'string' ? raw.guestId : '',
    guestName: typeof raw.guestName === 'string' ? raw.guestName : '',
    itemId: typeof raw.itemId === 'string' ? raw.itemId : '',
    itemName: typeof raw.itemName === 'string' ? raw.itemName : '',
    quantity: Number.isFinite(Number(raw.quantity)) ? Math.max(1, Math.floor(Number(raw.quantity))) : 1,
    amount: Number.isFinite(Number(raw.amount)) ? Math.max(0, Number(raw.amount)) : 0,
    note: typeof raw.note === 'string' ? raw.note : '',
    status,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date(0).toISOString(),
    reviewedAt: typeof raw.reviewedAt === 'string' ? raw.reviewedAt : null,
  };
}

function normalizeSong(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string') return null;
  return {
    id: raw.id,
    key: typeof raw.key === 'string' ? raw.key : raw.id,
    title: typeof raw.title === 'string' ? raw.title : 'Untitled',
    artist: typeof raw.artist === 'string' ? raw.artist : '',
    thumbnailUrl: typeof raw.thumbnailUrl === 'string' ? raw.thumbnailUrl : '',
    youtubeUrl: typeof raw.youtubeUrl === 'string' ? raw.youtubeUrl : '',
    spotifyUrl: typeof raw.spotifyUrl === 'string' ? raw.spotifyUrl : '',
    requestedBy: Array.isArray(raw.requestedBy) ? raw.requestedBy.filter((n) => typeof n === 'string' && n) : [],
    requests: Number.isFinite(Number(raw.requests)) ? Math.max(1, Math.floor(Number(raw.requests))) : 1,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date(0).toISOString(),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
  };
}

function normalizeFeedback(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string') return null;
  const ratings = {};
  for (const category of FEEDBACK_CATEGORIES) {
    const value = raw.ratings?.[category.key];
    if (!FEEDBACK_RATINGS.some((r) => r.key === value)) return null;
    ratings[category.key] = value;
  }
  return {
    id: raw.id,
    guestId: typeof raw.guestId === 'string' ? raw.guestId : '',
    guestName: typeof raw.guestName === 'string' ? raw.guestName : '',
    ratings,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date(0).toISOString(),
  };
}

function normalizeDb(raw) {
  const fresh = emptyDb();
  if (!raw || typeof raw !== 'object') return fresh;
  return {
    version: 1,
    settings: { ...DEFAULT_SETTINGS, ...(raw.settings || {}) },
    guests: Array.isArray(raw.guests) ? raw.guests.map(normalizeGuest).filter(Boolean) : [],
    activity: Array.isArray(raw.activity) ? raw.activity : [],
    gaming: {
      bookings: Array.isArray(raw.gaming?.bookings)
        ? raw.gaming.bookings.map(normalizeBooking).filter(Boolean)
        : [],
    },
    games: normalizeGames(raw.games),
    items: normalizeItems(raw.items),
    payments: Array.isArray(raw.payments) ? raw.payments.map(normalizePayment).filter(Boolean) : [],
    paymentRequests: Array.isArray(raw.paymentRequests)
      ? raw.paymentRequests.map(normalizePaymentRequest).filter(Boolean)
      : [],
    songs: Array.isArray(raw.songs) ? raw.songs.map(normalizeSong).filter(Boolean) : [],
    feedback: Array.isArray(raw.feedback) ? raw.feedback.map(normalizeFeedback).filter(Boolean) : [],
    counters: {
      nextGuest: Number.isFinite(Number(raw.counters?.nextGuest)) && Number(raw.counters.nextGuest) >= 1
        ? Math.floor(Number(raw.counters.nextGuest))
        : 1,
    },
    admin: {
      passcodeHash: typeof raw.admin?.passcodeHash === 'string' ? raw.admin.passcodeHash : '',
      sessionVersion: Number.isFinite(Number(raw.admin?.sessionVersion)) ? Number(raw.admin.sessionVersion) : 0,
      mailPasscodeHash: typeof raw.admin?.mailPasscodeHash === 'string' ? raw.admin.mailPasscodeHash : '',
      mailVersion: Number.isFinite(Number(raw.admin?.mailVersion)) ? Number(raw.admin.mailVersion) : 0,
    },
  };
}

function loadFileDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) return emptyDb();
  try {
    return normalizeDb(JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')));
  } catch {
    const backup = `${DATA_FILE}.corrupt-${Date.now()}`;
    try { fs.copyFileSync(DATA_FILE, backup); } catch { /* ignore */ }
    console.error('Could not read the data file. Starting fresh.');
    return emptyDb();
  }
}

function saveFileDb(state) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const temp = `${DATA_FILE}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(temp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(temp, DATA_FILE);
}

/* ------------------------------- Postgres layer ------------------------------ */

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS app_state (
  id INTEGER PRIMARY KEY,
  state JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
`;

let pool = null;
let pgReady = false;
let pgInitPromise = null;

// Last state this process loaded or saved. The merge in persist()
// compares the database copy to this base: anything the other server
// changed since the base is kept; anything only we changed is kept.
let baseDb = null;

function getPool() {
  if (!DATABASE_URL) return null;
  if (!pool) {
    // Loaded lazily so the file fallback never needs the driver at import time.
    throw new Error('Postgres pool not initialised.');
  }
  return pool;
}

function needsSsl(connectionString) {
  // Render's external URL needs SSL. The internal URL does not.
  try {
    const url = new URL(connectionString);
    const host = url.hostname || '';
    const isLocal = host.endsWith('.internal') || host === 'localhost' || host === '127.0.0.1' || host === '::1';
    return !isLocal && host.includes('.');
  } catch {
    return false;
  }
}

async function initPostgres() {
  if (pgInitPromise) return pgInitPromise;
  pgInitPromise = (async () => {
    const pg = (await import('pg')).default;
    pool = new pg.Pool({
      connectionString: DATABASE_URL,
      ssl: needsSsl(DATABASE_URL) ? { rejectUnauthorized: false } : false,
      max: 5,
    });
    pool.on('error', (err) => {
      console.error('Postgres connection error:', err.message);
      pgReady = false;
    });
    await pool.query(SCHEMA_SQL);

    const local = loadFileDb();
    const { rows } = await pool.query('SELECT state FROM app_state WHERE id = 1');
    if (rows.length === 0) {
      // First run on Postgres: seed from the local file, if it has data.
      await pool.query('INSERT INTO app_state (id, state) VALUES (1, $1::jsonb) ON CONFLICT (id) DO NOTHING', [
        JSON.stringify(normalizeDb(local)),
      ]);
    }
    pgReady = true;
    return true;
  })();
  return pgInitPromise;
}

async function loadDb() {
  if (DATABASE_URL) {
    await initPostgres();
    const { rows } = await getPool().query('SELECT state FROM app_state WHERE id = 1');
    return normalizeDb(rows[0]?.state ?? emptyDb());
  }
  return loadFileDb();
}

async function persist(state) {
  if (DATABASE_URL) {
    if (!pgReady) {
      throw new Error('Postgres is not available. Refusing to save to the local file.');
    }
    // Shared DB: another server (local or production) may have saved
    // after our last load. Re-read the database and three-way merge it
    // into our snapshot, so this write cannot erase the other server's
    // guests, revokes, edits, check-ins, settings, or passcode changes.
    const { rows } = await getPool().query('SELECT state FROM app_state WHERE id = 1');
    const fresh = rows[0]?.state;
    if (fresh && typeof fresh === 'object') {
      const merged = mergeExternal(fresh, state, baseDb);
      if (merged !== state) {
        // Keep the live state in sync with what we are about to write.
        db = merged;
      }
      state = merged;
    }
    await getPool().query(
      `INSERT INTO app_state (id, state, updated_at) VALUES (1, $1::jsonb, now())
       ON CONFLICT (id) DO UPDATE SET state = EXCLUDED.state, updated_at = now()`,
      [JSON.stringify(state)],
    );
    baseDb = JSON.parse(JSON.stringify(state));
    return;
  }
  const merged = mergeWithFile(state);
  saveFileDb(merged);
  baseDb = JSON.parse(JSON.stringify(merged));
  // The merged state may include the other process's guests. Keep the
  // live state in sync, but never clobber newer in-memory unsaved
  // changes: saveQueue writes are serialised, so db may be ahead of
  // the snapshot we just saved. Only adopt the merge when the live
  // state still equals the snapshot up to this write.
  if (db === merged || JSON.stringify(db) === JSON.stringify(state)) {
    db = merged;
  }
}

/* --------------------------------- Live state -------------------------------- */

let db = loadFileDb();
let saveQueue = Promise.resolve();
let saveSeq = 0;

// File mode with one process: merge is a no-op in practice because the
// file on disk equals the base. With two processes on one file (the
// shared-database test), the same three-way merge protects the other
// process's changes. loadFileDb() normalises, so the merge always
// works on comparable shapes.
function mergeWithFile(ours) {
  try {
    return mergeExternal(loadFileDb(), ours, baseDb);
  } catch {
    return ours;
  }
}

// Three-way merge for the shared database (local + production).
// base = last state this process loaded or saved.
// fresh = current database state, possibly written by the other server.
// ours = the state we are about to save.
// - Guests: if only we changed a guest, keep ours. If only the other
//   side changed it, keep theirs. A delete by either side stays
//   deleted, even if the other side edited the guest after the base.
//   New guests from either side are kept.
// - A check-in never gets undone in a merge: if either side has
//   checkedInAt on a guest, the merged guest keeps the earliest time.
//   A later undo on a fresh base still works (the other side did not
//   change the guest since the base, so our copy wins).
// - Settings and passcode fields follow the same rule per value:
//   we changed it -> keep ours; only they changed it -> keep theirs;
//   both changed it differently -> ours wins.
// - Activity is unioned by id, newest first.
// - The pass counter only rises, so pass IDs never clash.
function mergeSettings(base, fresh, ours) {
  const out = { ...fresh.settings };
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    const baseVal = base?.settings?.[key];
    const freshVal = fresh.settings?.[key];
    const ourVal = ours.settings?.[key];
    out[key] = ourVal !== baseVal ? ourVal : freshVal;
  }
  return out;
}

function mergeAdmin(base, fresh, ours) {
  const out = { ...(fresh.admin || {}) };
  const fields = ['passcodeHash', 'sessionVersion', 'mailPasscodeHash', 'mailVersion'];
  for (const f of fields) {
    const baseVal = base?.admin?.[f];
    const freshVal = fresh.admin?.[f];
    const ourVal = ours.admin?.[f];
    out[f] = ourVal !== baseVal ? ourVal : freshVal;
  }
  return out;
}

function guestChanged(a, b) {
  if (!a || !b) return a !== b;
  return JSON.stringify(a) !== JSON.stringify(b);
}

function mergeExternal(freshRaw, ours, baseRaw) {
  const fresh = normalizeDb(freshRaw);
  const base = baseRaw ? normalizeDb(baseRaw) : emptyDb();

  const baseById = new Map((base.guests || []).map((g) => [g.id, g]));
  const freshById = new Map((fresh.guests || []).map((g) => [g.id, g]));

  const guests = [];
  const seen = new Set();

  for (const ourGuest of ours.guests || []) {
    seen.add(ourGuest.id);
    const baseGuest = baseById.get(ourGuest.id);
    const freshGuest = freshById.get(ourGuest.id);
    const weChanged = guestChanged(ourGuest, baseGuest);
    const theyChanged = guestChanged(freshGuest, baseGuest);

    if (!freshGuest) {
      // The guest is missing from the database copy.
      // - In the base: the other side deleted it. A delete beats an edit.
      // - Not in the base: it is new in our copy (we just created it).
      //   The database copy simply predates our write. Keep it.
      if (baseGuest) continue;
      guests.push(ourGuest);
      continue;
    }
    if (!theyChanged) {
      guests.push(ourGuest);
    } else if (!weChanged) {
      guests.push(freshGuest);
    } else if (JSON.stringify(ourGuest) === JSON.stringify(freshGuest)) {
      guests.push(ourGuest);
    } else {
      // Both changed it. Start from our copy, then never undo a check-in.
      const mergedGuest = { ...ourGuest };
      if (ourGuest.checkedInAt && freshGuest.checkedInAt) {
        mergedGuest.checkedInAt = ourGuest.checkedInAt < freshGuest.checkedInAt
          ? ourGuest.checkedInAt
          : freshGuest.checkedInAt;
      } else if (freshGuest.checkedInAt) {
        mergedGuest.checkedInAt = freshGuest.checkedInAt;
      }
      guests.push(mergedGuest);
    }
  }

  for (const freshGuest of fresh.guests) {
    if (seen.has(freshGuest.id)) continue;
    // Not in our copy. Keep it unless we deleted it after the base.
    // A guest that was in the base and is gone from our copy was
    // deleted by us on purpose. A guest never in the base is new
    // from the other server and is kept.
    if (baseById.has(freshGuest.id)) continue;
    guests.push(freshGuest);
  }

  // Activity: union by id, newest first. An entry that was in the base and
  // is gone from either copy was cleared on purpose, so keep it removed.
  const actBaseIds = new Set((base.activity || []).map((a) => a.id));
  const actFreshIds = new Set((fresh.activity || []).map((a) => a.id));
  const actOursIds = new Set((ours.activity || []).map((a) => a.id));
  const activityMap = new Map();
  for (const a of [...(ours.activity || []), ...(fresh.activity || [])]) {
    if (actBaseIds.has(a.id) && (!actOursIds.has(a.id) || !actFreshIds.has(a.id))) continue;
    if (!activityMap.has(a.id)) activityMap.set(a.id, a);
  }
  const activity = [...activityMap.values()];
  activity.sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
  if (activity.length > 1500) activity.length = 1500;

  return {
    version: 1,
    settings: mergeSettings(base, fresh, ours),
    guests,
    activity,
    gaming: { bookings: mergeBookings(base, fresh, ours) },
    games: mergeGames(base, fresh, ours),
    items: mergeItems(base, fresh, ours),
    payments: mergePayments(base, fresh, ours),
    paymentRequests: mergePaymentRequests(base, fresh, ours),
    songs: mergeSongs(base, fresh, ours),
    feedback: mergeFeedback(base, fresh, ours),
    counters: {
      nextGuest: Math.max(ours.counters?.nextGuest || 1, fresh.counters?.nextGuest || 1),
    },
    admin: mergeAdmin(base, fresh, ours),
  };
}

function mergeGames(base, fresh, ours) {
  const baseById = new Map((base?.games || []).map((g) => [g.id, g]));
  const freshById = new Map((fresh?.games || []).map((g) => [g.id, g]));
  const oursById = new Map((ours?.games || []).map((g) => [g.id, g]));
  const allIds = new Set([...freshById.keys(), ...oursById.keys()]);
  const out = [];
  for (const id of allIds) {
    const b = baseById.get(id);
    const f = freshById.get(id);
    const o = oursById.get(id);
    if (!o) {
      if (!b && f) out.push(f);
      continue;
    }
    if (!f) {
      if (!b) out.push(o);
      continue;
    }
    const oChanged = !b || o.title !== b.title || o.tag !== b.tag || o.imageUrl !== b.imageUrl || o.updatedAt !== b.updatedAt;
    const fChanged = !b || f.title !== b.title || f.tag !== b.tag || f.imageUrl !== b.imageUrl || f.updatedAt !== b.updatedAt;
    if (oChanged && !fChanged) out.push(o);
    else if (fChanged && !oChanged) out.push(f);
    else out.push(String(o.updatedAt || '') >= String(f.updatedAt || '') ? o : f);
  }
  return normalizeGames(out);
}

function mergeItems(base, fresh, ours) {
  const baseById = new Map((base?.items || []).map((i) => [i.id, i]));
  const freshById = new Map((fresh?.items || []).map((i) => [i.id, i]));
  const oursById = new Map((ours?.items || []).map((i) => [i.id, i]));
  const allIds = new Set([...freshById.keys(), ...oursById.keys()]);
  const out = [];
  for (const id of allIds) {
    const b = baseById.get(id);
    const f = freshById.get(id);
    const o = oursById.get(id);
    if (!o) {
      // Deleted by us if it was in base; otherwise newly added on the other server.
      if (!b && f) out.push(f);
      continue;
    }
    if (!f) {
      // Deleted on the other server if it was in base; otherwise newly added by us.
      if (!b) out.push(o);
      continue;
    }
    const oChanged = !b || o.votes !== b.votes || o.updatedAt !== b.updatedAt;
    const fChanged = !b || f.votes !== b.votes || f.updatedAt !== b.updatedAt;
    if (oChanged && !fChanged) out.push(o);
    else if (fChanged && !oChanged) out.push(f);
    else out.push(String(o.updatedAt || '') >= String(f.updatedAt || '') ? o : f);
  }
  return normalizeItems(out);
}

function mergePayments(base, fresh, ours) {
  const baseIds = new Set((base?.payments || []).map((p) => p.id));
  const freshById = new Map((fresh?.payments || []).map((p) => [p.id, p]));
  const oursById = new Map((ours?.payments || []).map((p) => [p.id, p]));
  const out = [];
  const seen = new Set();
  for (const p of ours?.payments || []) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    if (baseIds.has(p.id) && !freshById.has(p.id)) continue;
    out.push(p);
  }
  for (const p of fresh?.payments || []) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    if (baseIds.has(p.id) && !oursById.has(p.id)) continue;
    out.push(p);
  }
  out.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return out;
}

function mergeSongs(base, fresh, ours) {
  const baseById = new Map((base?.songs || []).map((s) => [s.id, s]));
  const freshById = new Map((fresh?.songs || []).map((s) => [s.id, s]));
  const oursById = new Map((ours?.songs || []).map((s) => [s.id, s]));
  const allIds = new Set([...freshById.keys(), ...oursById.keys()]);
  const out = [];
  for (const id of allIds) {
    const b = baseById.get(id);
    const f = freshById.get(id);
    const o = oursById.get(id);
    if (!o) {
      if (!b && f) out.push(f);
      continue;
    }
    if (!f) {
      if (!b) out.push(o);
      continue;
    }
    const oChanged = !b || o.requests !== b.requests || o.updatedAt !== b.updatedAt;
    const fChanged = !b || f.requests !== b.requests || f.updatedAt !== b.updatedAt;
    if (oChanged && !fChanged) out.push(o);
    else if (fChanged && !oChanged) out.push(f);
    else out.push(String(o.updatedAt || '') >= String(f.updatedAt || '') ? o : f);
  }
  return out;
}

// Feedback records never change. Keep the union by id, newest first.
function mergeFeedback(base, fresh, ours) {
  const out = [];
  const seen = new Set();
  for (const entry of [...(ours?.feedback || []), ...(fresh?.feedback || [])]) {
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    out.push(entry);
  }
  out.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return out;
}

function mergePaymentRequests(base, fresh, ours) {
  const baseById = new Map((base?.paymentRequests || []).map((r) => [r.id, r]));
  const freshById = new Map((fresh?.paymentRequests || []).map((r) => [r.id, r]));
  const oursById = new Map((ours?.paymentRequests || []).map((r) => [r.id, r]));
  const allIds = new Set([...freshById.keys(), ...oursById.keys()]);
  const out = [];
  for (const id of allIds) {
    const b = baseById.get(id);
    const f = freshById.get(id);
    const o = oursById.get(id);
    if (!o) {
      if (!b && f) out.push(f);
      continue;
    }
    if (!f) {
      if (!b) out.push(o);
      continue;
    }
    const oChanged = !b || o.status !== b.status || o.reviewedAt !== b.reviewedAt;
    const fChanged = !b || f.status !== b.status || f.reviewedAt !== b.reviewedAt;
    if (oChanged && !fChanged) out.push(o);
    else if (fChanged && !oChanged) out.push(f);
    else out.push(String(o.reviewedAt || '') >= String(f.reviewedAt || '') ? o : f);
  }
  out.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return out;
}

// Booking merge. A booking never changes, so a missing booking means
// the other side cancelled it (delete wins). New bookings from either
// side are kept. If two servers booked the same slot at the same time,
// the earlier booking keeps the slot and the later one is dropped.
function mergeBookings(base, fresh, ours) {
  const baseIds = new Set((base.gaming?.bookings || []).map((b) => b.id));
  const freshById = new Map((fresh.gaming?.bookings || []).map((b) => [b.id, b]));
  const oursById = new Map((ours.gaming?.bookings || []).map((b) => [b.id, b]));
  const candidates = [];
  const seen = new Set();

  for (const b of ours.gaming?.bookings || []) {
    if (seen.has(b.id)) continue;
    seen.add(b.id);
    // In the base and gone from the database copy: the other side cancelled it.
    if (baseIds.has(b.id) && !freshById.has(b.id)) continue;
    candidates.push(b);
  }
  for (const b of fresh.gaming?.bookings || []) {
    if (seen.has(b.id)) continue;
    seen.add(b.id);
    // In the base and gone from our copy: we cancelled it.
    if (baseIds.has(b.id) && !oursById.has(b.id)) continue;
    candidates.push(b);
  }

  candidates.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  const takenSlots = new Set();
  const out = [];
  for (const b of candidates) {
    if (takenSlots.has(b.slot)) continue;
    takenSlots.add(b.slot);
    out.push(b);
  }
  return out;
}

export async function initStore() {
  db = await loadDb();
  baseDb = JSON.parse(JSON.stringify(db));
  return db;
}

// Both servers share one database. Reload the in-memory state before
// each API request so a change made by the other server is visible
// here. Runs in Postgres mode and file mode alike.
export async function refreshDb() {
  db = await loadDb();
  baseDb = JSON.parse(JSON.stringify(db));
  return db;
}

export function isPostgresRequired() {
  return failClosed;
}

let lastSaveError = null;

function enqueuePersist(snapshot, report) {
  const mySeq = ++saveSeq;
  saveQueue = saveQueue
    .catch(() => {})
    .then(async () => {
      // Skip stale writes: only the newest queued state matters.
      if (mySeq < saveSeq) return;
      try {
        await persist(snapshot);
        lastSaveError = null;
      } catch (error) {
        lastSaveError = error;
        console.error('Could not save data.', error.message);
        if (report) throw error;
      }
    });
  return saveQueue;
}

function schedulePersist() {
  // Fire-and-forget for the synchronous helpers. commit() awaits the write.
  return enqueuePersist(JSON.parse(JSON.stringify(db)));
}

export async function commit() {
  const snapshot = JSON.parse(JSON.stringify(db));
  await enqueuePersist(snapshot, true);
  // A stale queued write may have failed before this one ran.
  // Surface it so the route returns a 500, not a false success.
  if (lastSaveError) throw lastSaveError;
}

export function getDb() {
  return db;
}

export function getSettings() {
  return db.settings;
}

export function saveSettings(nextSettings) {
  db.settings = nextSettings;
  schedulePersist();
}

export function getPasscodeHash() {
  return db.admin?.passcodeHash || '';
}

export function setPasscodeHash(hash) {
  if (!db.admin) db.admin = { passcodeHash: '', sessionVersion: 0 };
  db.admin.passcodeHash = hash;
  db.admin.sessionVersion = (db.admin.sessionVersion || 0) + 1;
  schedulePersist();
  return db.admin.sessionVersion;
}

export function getSessionVersion() {
  return db.admin?.sessionVersion || 0;
}

export function getMailPasscodeHash() {
  return db.admin?.mailPasscodeHash || '';
}

export function setMailPasscodeHash(hash) {
  if (!db.admin) db.admin = { passcodeHash: '', sessionVersion: 0, mailPasscodeHash: '', mailVersion: 0 };
  db.admin.mailPasscodeHash = hash;
  db.admin.mailVersion = (db.admin.mailVersion || 0) + 1;
  schedulePersist();
  return db.admin.mailVersion;
}

export function getMailVersion() {
  return db.admin?.mailVersion || 0;
}

export function markPassEmailed(id) {
  const guest = findGuestById(id);
  if (!guest) return null;
  guest.passEmailedAt = new Date().toISOString();
  guest.updatedAt = guest.passEmailedAt;
  schedulePersist();
  return guest;
}

export function clearDatabase() {
  const removedGuests = db.guests.length;
  const removedActivity = db.activity.length;
  db.guests = [];
  db.activity = [];
  db.gaming = { bookings: [] };
  db.games = DEFAULT_GAMES.map((g) => ({ ...g }));
  db.items = DEFAULT_BBQ_ITEMS.map((item) => ({ ...item }));
  db.payments = [];
  db.paymentRequests = [];
  db.songs = [];
  db.feedback = [];
  db.counters = { nextGuest: 1 };
  schedulePersist();
  return { guests: removedGuests, activity: removedActivity };
}

export function createGuest({ name, email = '', phone = '', note = '', duty = '', duties = undefined }) {
  const now = new Date().toISOString();
  const normalizedDuties = normalizeDuties(duties !== undefined ? duties : duty);
  const guest = {
    id: `BBQ-${String(db.counters.nextGuest).padStart(4, '0')}`,
    token: crypto.randomBytes(12).toString('base64url'),
    name,
    email,
    phone,
    note,
    duties: normalizedDuties,
    duty: normalizedDuties.join(', '),
    createdAt: now,
    updatedAt: now,
    checkedInAt: null,
    checkedOutAt: null,
    revokedAt: null,
    passEmailedAt: null,
  };
  db.counters.nextGuest += 1;
  db.guests.push(guest);
  return guest;
}

export function getGamingBookings() {
  return [...db.gaming.bookings].sort((a, b) => a.slot.localeCompare(b.slot));
}

export function findBookingBySlot(slot) {
  return db.gaming.bookings.find((booking) => booking.slot === slot);
}

export function findBookingById(id) {
  return db.gaming.bookings.find((booking) => booking.id === id);
}

// Atomic booking. In Postgres mode the row is locked in a transaction,
// so two servers (local and production) cannot book the same slot at the
// same time. In file mode the check and the add run in one synchronous
// step (single process). Returns { booking } or { conflict: true }.
export async function bookGamingSlot({ slot, guestId = null, name, game }) {
  const now = new Date().toISOString();
  const booking = { id: crypto.randomUUID(), slot, guestId: guestId || null, name, game, createdAt: now };
  const activityEntry = {
    id: crypto.randomUUID(),
    timestamp: now,
    kind: 'gaming',
    outcome: 'info',
    guestId: guestId || null,
    guestName: name,
    message: `Gaming slot ${slot} booked by ${name} for ${game}.`,
  };

  if (DATABASE_URL) {
    await initPostgres();
    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query('SELECT state FROM app_state WHERE id = 1 FOR UPDATE');
      const fresh = normalizeDb(rows[0]?.state ?? emptyDb());
      if (fresh.gaming.bookings.some((item) => item.slot === slot)) {
        await client.query('ROLLBACK');
        db = fresh;
        baseDb = JSON.parse(JSON.stringify(fresh));
        return { conflict: true };
      }
      fresh.gaming.bookings.push(normalizeBooking(booking));
      fresh.activity.unshift(activityEntry);
      if (fresh.activity.length > 1500) fresh.activity.length = 1500;
      await client.query(
        `INSERT INTO app_state (id, state, updated_at) VALUES (1, $1::jsonb, now())
         ON CONFLICT (id) DO UPDATE SET state = EXCLUDED.state, updated_at = now()`,
        [JSON.stringify(fresh)],
      );
      await client.query('COMMIT');
      db = fresh;
      baseDb = JSON.parse(JSON.stringify(fresh));
      return { booking };
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // The transaction already ended.
      }
      throw error;
    } finally {
      client.release();
    }
  }

  if (db.gaming.bookings.some((item) => item.slot === slot)) return { conflict: true };
  db.gaming.bookings.push(booking);
  db.activity.unshift(activityEntry);
  if (db.activity.length > 1500) db.activity.length = 1500;
  // Write now, before the response, so the next request sees the booking.
  saveFileDb(db);
  baseDb = JSON.parse(JSON.stringify(db));
  return { booking };
}

export function deleteGamingBooking(id) {
  const index = db.gaming.bookings.findIndex((booking) => booking.id === id);
  if (index === -1) return null;
  const [removed] = db.gaming.bookings.splice(index, 1);
  return removed;
}

export function getGames() {
  return [...(db.games || [])];
}

export function createGame({ title, tag = 'Game', imageUrl = '', bg = 'linear-gradient(160deg, #1c1c24, #3d556e)' }) {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  const id = `${slug || 'game'}-${crypto.randomBytes(3).toString('hex')}`;
  const game = {
    id,
    title,
    tag: tag || 'Game',
    imageUrl: imageUrl || '',
    bg,
    updatedAt: new Date().toISOString(),
  };
  if (!Array.isArray(db.games)) db.games = [];
  db.games.push(game);
  return game;
}

export function updateGame(id, { title, tag, imageUrl }) {
  const game = (db.games || []).find((entry) => entry.id === id);
  if (!game) return null;
  if (title !== undefined) game.title = title;
  if (tag !== undefined) game.tag = tag || 'Game';
  if (imageUrl !== undefined) game.imageUrl = imageUrl;
  game.updatedAt = new Date().toISOString();
  return game;
}

export function deleteGame(id) {
  if (!Array.isArray(db.games)) return null;
  const index = db.games.findIndex((entry) => entry.id === id);
  if (index === -1) return null;
  const [removed] = db.games.splice(index, 1);
  return removed;
}

export function getItems() {
  return [...(db.items || [])].sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name));
}

export function voteItem(id, delta) {
  const item = (db.items || []).find((entry) => entry.id === id);
  if (!item) return null;
  item.votes = Math.max(0, item.votes + (delta >= 0 ? 1 : -1));
  item.updatedAt = new Date().toISOString();
  return item;
}

export function createItem({ name, category = 'BBQ', unit = 'unit', imageUrl = '' }) {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  const id = `${slug || 'item'}-${crypto.randomBytes(3).toString('hex')}`;
  const item = {
    id,
    name,
    category: category || 'BBQ',
    unit: unit || 'unit',
    imageUrl: imageUrl || '',
    votes: 0,
    updatedAt: new Date().toISOString(),
  };
  if (!Array.isArray(db.items)) db.items = [];
  db.items.push(item);
  return item;
}

export function deleteItem(id) {
  if (!Array.isArray(db.items)) return null;
  const index = db.items.findIndex((entry) => entry.id === id);
  if (index === -1) return null;
  const [removed] = db.items.splice(index, 1);
  return removed;
}

export function updateItem(id, { name, category, unit, imageUrl }) {
  const item = (db.items || []).find((entry) => entry.id === id);
  if (!item) return null;
  if (name !== undefined) item.name = name;
  if (category !== undefined) item.category = category || 'BBQ';
  if (unit !== undefined) item.unit = unit || 'unit';
  if (imageUrl !== undefined) item.imageUrl = imageUrl;
  item.updatedAt = new Date().toISOString();
  return item;
}

export function getPayments() {
  return [...(db.payments || [])].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export function createPayment({ guestId, guestName, itemId, itemName, quantity, amount, note = '' }) {
  const payment = {
    id: crypto.randomUUID(),
    guestId,
    guestName,
    itemId,
    itemName,
    quantity: Math.max(1, Math.floor(Number(quantity) || 1)),
    amount: Math.max(0, Number(amount) || 0),
    note,
    createdAt: new Date().toISOString(),
  };
  if (!Array.isArray(db.payments)) db.payments = [];
  db.payments.unshift(payment);
  return payment;
}

export function deletePayment(id) {
  if (!Array.isArray(db.payments)) return null;
  const index = db.payments.findIndex((p) => p.id === id);
  if (index === -1) return null;
  const [removed] = db.payments.splice(index, 1);
  return removed;
}

export function updatePayment(id, { guestId, guestName, itemId, itemName, quantity, amount, note }) {
  if (!Array.isArray(db.payments)) return null;
  const payment = db.payments.find((p) => p.id === id);
  if (!payment) return null;
  payment.guestId = guestId;
  payment.guestName = guestName;
  payment.itemId = itemId;
  payment.itemName = itemName;
  payment.quantity = Math.max(1, Math.floor(Number(quantity) || 1));
  payment.amount = Math.max(0, Number(amount) || 0);
  payment.note = note || '';
  return payment;
}

export function getPaymentRequests() {
  return [...(db.paymentRequests || [])].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export function createPaymentRequest({ guestId, guestName, itemId, itemName, quantity, amount, note = '' }) {
  const req = {
    id: crypto.randomUUID(),
    guestId,
    guestName,
    itemId,
    itemName,
    quantity: Math.max(1, Math.floor(Number(quantity) || 1)),
    amount: Math.max(0, Number(amount) || 0),
    note,
    status: 'pending',
    createdAt: new Date().toISOString(),
    reviewedAt: null,
  };
  if (!Array.isArray(db.paymentRequests)) db.paymentRequests = [];
  db.paymentRequests.unshift(req);
  return req;
}

export function reviewPaymentRequest(id, status) {
  const req = (db.paymentRequests || []).find((entry) => entry.id === id);
  if (!req) return null;
  req.status = status === 'approved' ? 'approved' : 'rejected';
  req.reviewedAt = new Date().toISOString();
  return req;
}

export function getSongs() {
  return [...(db.songs || [])].sort(
    (a, b) => b.requests - a.requests || String(b.createdAt).localeCompare(String(a.createdAt))
  );
}

export function findSongByUrl(url) {
  if (!url) return null;
  return (db.songs || []).find((s) => s.youtubeUrl === url || s.spotifyUrl === url) || null;
}

export function requestSong({ key, title, artist = '', thumbnailUrl = '', youtubeUrl = '', spotifyUrl = '', guestName = '' }) {
  if (!Array.isArray(db.songs)) db.songs = [];
  const existing = db.songs.find(
    (s) =>
      (key && s.key === key) ||
      (youtubeUrl && s.youtubeUrl === youtubeUrl) ||
      (spotifyUrl && s.spotifyUrl === spotifyUrl)
  );
  const now = new Date().toISOString();
  if (existing) {
    if (!Array.isArray(existing.requestedBy)) existing.requestedBy = [];
    if (guestName && existing.requestedBy.includes(guestName)) {
      return { ...existing, alreadyRequested: true };
    }
    existing.requests += 1;
    existing.updatedAt = now;
    if (guestName) existing.requestedBy.push(guestName);
    if (!existing.youtubeUrl && youtubeUrl) existing.youtubeUrl = youtubeUrl;
    if (!existing.spotifyUrl && spotifyUrl) existing.spotifyUrl = spotifyUrl;
    return existing;
  }
  const song = {
    id: crypto.randomUUID(),
    key: key || title.toLowerCase(),
    title,
    artist,
    thumbnailUrl,
    youtubeUrl,
    spotifyUrl,
    requestedBy: guestName ? [guestName] : [],
    requests: 1,
    createdAt: now,
    updatedAt: now,
  };
  db.songs.unshift(song);
  return song;
}

export function bumpSongRequest(id, delta, guestName = '') {
  if (!Array.isArray(db.songs)) return null;
  const idx = db.songs.findIndex((s) => s.id === id);
  if (idx === -1) return null;
  const song = db.songs[idx];
  if (!Array.isArray(song.requestedBy)) song.requestedBy = [];
  if (delta < 0) {
    // Only a guest in requestedBy can remove their own request.
    if (guestName && !song.requestedBy.includes(guestName)) {
      return { error: 'not-requested' };
    }
    if (song.requests <= 1) {
      db.songs.splice(idx, 1);
      return { ...song, requests: 0, deleted: true };
    }
    song.requests -= 1;
    if (guestName) {
      song.requestedBy = song.requestedBy.filter((n) => n !== guestName);
    }
  } else {
    if (guestName && song.requestedBy.includes(guestName)) {
      return song;
    }
    song.requests += 1;
    if (guestName) {
      song.requestedBy.push(guestName);
    }
  }
  song.updatedAt = new Date().toISOString();
  return song;
}

export function getFeedback() {
  return [...(db.feedback || [])].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}

// ratings: { overall, food, service, gaming, songs, drinks, venue }
// Every category must have a valid rating choice.
export function addFeedback({ guestId = '', guestName = '', ratings } = {}) {
  const clean = {};
  for (const category of FEEDBACK_CATEGORIES) {
    const value = ratings?.[category.key];
    if (!FEEDBACK_RATINGS.some((r) => r.key === value)) {
      return { error: `Choose a rating for ${category.label.toLowerCase()}.` };
    }
    clean[category.key] = value;
  }
  const entry = {
    id: crypto.randomUUID(),
    guestId: String(guestId || ''),
    guestName: String(guestName || ''),
    ratings: clean,
    createdAt: new Date().toISOString(),
  };
  if (!Array.isArray(db.feedback)) db.feedback = [];
  db.feedback.unshift(entry);
  return { entry };
}

export function deleteSong(id) {
  if (!Array.isArray(db.songs)) return null;
  const idx = db.songs.findIndex((s) => s.id === id);
  if (idx === -1) return null;
  const [removed] = db.songs.splice(idx, 1);
  return removed;
}

export function findGuestById(id) {
  return db.guests.find((guest) => guest.id === id);
}

export function findGuestByToken(token) {
  return db.guests.find((guest) => guest.token === token);
}

export function deleteGuest(id) {
  const index = db.guests.findIndex((guest) => guest.id === id);
  if (index === -1) return false;
  db.guests.splice(index, 1);
  return true;
}

export function deleteActivityEntry(id) {
  const index = db.activity.findIndex((entry) => entry.id === id);
  if (index === -1) return false;
  db.activity.splice(index, 1);
  return true;
}

export function logActivity({ kind, outcome = 'info', guestId = null, guestName = '', message }) {
  const entry = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    kind,
    outcome,
    guestId,
    guestName,
    message,
  };
  db.activity.unshift(entry);
  if (db.activity.length > 1500) db.activity.length = 1500;
  return entry;
}

export function getStats() {
  const total = db.guests.length;
  const revoked = db.guests.filter((guest) => guest.revokedAt).length;
  const active = total - revoked;
  const checkedIn = db.guests.filter((guest) => guest.checkedInAt && !guest.revokedAt).length;
  return {
    total,
    active,
    revoked,
    checkedIn,
    waiting: active - checkedIn,
    attendanceRate: active === 0 ? 0 : Math.round((checkedIn / active) * 100),
  };
}
