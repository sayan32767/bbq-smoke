// Two-process shared-database test.
//
// Starts two copies of the server on one shared database file (ports
// 4211 and 4212). The middleware refresh normally keeps both servers
// in sync. The hole this test guards is the save path itself: a
// process whose snapshot was taken before the other process wrote
// (a request already in flight, or a queued save) must three-way
// merge on write instead of overwriting the database blob.
//
// How the stale write is made real: A's scan request is sent while B
// is still making its changes. B's requests are awaited first, so by
// the time A's response returns, B's writes are already in the
// database and A's save (queued while B wrote) must merge over them.
// A's snapshot for its scan is taken before B's later writes land.
// Both directions are checked.
//
// Proves, from the database file itself (the shared truth):
//   1. B's revoke survives A's later activity save.
//   2. B's delete survives A's later activity save.
//   3. B's edit survives A's later activity save.
//   4. B's check-in survives A's stale save AND A's console scan is
//      denied as already checked in.
//   5. B's settings change survives A's later guest save.
//   6. B's passcode change survives A's later guest save, and the new
//      passcode works while the old one fails.
//   7. B's new guest survives A's later activity save, with no pass ID
//      clash; A-added guest also survives B's later activity save.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'bbq-two-'));
const DB_FILE = path.join(DIR, 'db.json');
const PASSCODE = 'two-process-passcode';
const NEW_PASSCODE = 'two-process-new-passcode';

const PORT_A = 4211;
const PORT_B = 4212;

let checks = 0;
function assert(condition, message) {
  checks += 1;
  if (!condition) throw new Error(`Assertion failed: ${message}`);
}

function readDb() {
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}

let outA = '';
let outB = '';
function startServer(port, tag) {
  const proc = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      HOST: '127.0.0.1',
      DATA_DIR: DIR,
      DATABASE_URL: '',
      ADMIN_PASSCODE: PASSCODE,
      APP_SECRET: 'two-process-secret-not-for-production',
      NODE_ENV: 'test',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  proc.stdout.on('data', (c) => {
    if (tag === 'A') outA += c.toString();
    else outB += c.toString();
  });
  proc.stderr.on('data', (c) => {
    if (tag === 'A') outA += c.toString();
    else outB += c.toString();
  });
  return proc;
}

async function waitFor(port) {
  for (let i = 0; i < 60; i += 1) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (r.ok) return;
    } catch { /* starting */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Server on ${port} did not start.`);
}

function client(port) {
  let cookie = '';
  async function req(urlPath, { method = 'GET', body, auth = true } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (auth && cookie) headers.Cookie = cookie;
    const res = await fetch(`http://127.0.0.1:${port}${urlPath}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const setCookie = res.headers.get('set-cookie') || '';
    if (setCookie.startsWith('bbq_admin=')) cookie = setCookie.split(';')[0];
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { status: res.status, data };
  }
  return { req, setCookie(v) { cookie = v; }, getCookie() { return cookie; } };
}

let A;
let B;
const procs = [];

async function run() {
  const procA = startServer(PORT_A, 'A');
  const procB = startServer(PORT_B, 'B');
  procs.push(procA, procB);
  await waitFor(PORT_A);
  await waitFor(PORT_B);
  A = client(PORT_A);
  B = client(PORT_B);

  // ---- Seed: five guests on A. -------------------------------------
  let res = await A.req('/api/admin/login', { method: 'POST', body: { passcode: PASSCODE }, auth: false });
  assert(res.status === 200, 'A logs in');

  const seed = [
    ['Revoke Target', 'revoke@example.com'],
    ['Delete Target', 'delete@example.com'],
    ['Edit Target', 'edit@example.com'],
    ['Checkin Target', 'checkin@example.com'],
    ['Settings Target', 'settings@example.com'],
  ];
  const ids = {};
  for (const [name, email] of seed) {
    res = await A.req('/api/admin/guests', { method: 'POST', body: { name, email } });
    assert(res.status === 201, `seed guest ${name} created`);
    ids[name] = res.data.guest;
  }

  res = await B.req('/api/admin/login', { method: 'POST', body: { passcode: PASSCODE }, auth: false });
  assert(res.status === 200, 'B logs in');

  // Let B refresh once so its base includes the seed guests.
  res = await B.req('/api/admin/guests');
  assert(res.data.guests.length === 5, 'B sees the five seed guests');

  const heldCookie = A.getCookie();
  assert(heldCookie, 'A holds a session cookie');

  // Start A's scan. A takes its snapshot and queues its save now.
  // Do not await it yet: B writes while A's request is in flight.
  const staleScanPromise = A.req('/api/admin/scan', {
    method: 'POST',
    body: { payload: 'junk-pass-000' },
  });

  // ---- B acts while A's request is in flight. ------------------------
  // 1. Revoke.
  res = await B.req(`/api/admin/guests/${ids['Revoke Target'].id}`, {
    method: 'PATCH',
    body: { revoked: true },
  });
  assert(res.status === 200 && res.data.guest.revokedAt, 'B revokes a guest');

  // 2. Delete.
  res = await B.req(`/api/admin/guests/${ids['Delete Target'].id}`, { method: 'DELETE' });
  assert(res.status === 200, 'B deletes a guest');

  // 3. Edit.
  res = await B.req(`/api/admin/guests/${ids['Edit Target'].id}`, {
    method: 'PATCH',
    body: { name: 'Edited By B', note: 'b-was-here' },
  });
  assert(res.status === 200 && res.data.guest.name === 'Edited By B', 'B edits a guest');

  // 4. Check-in via scan.
  const checkinGuest = ids['Checkin Target'];
  const payload = JSON.stringify({
    v: 1,
    event: 'Smoke & Sizzle BBQ',
    id: checkinGuest.id,
    name: checkinGuest.name,
    token: checkinGuest.token,
  });
  res = await B.req('/api/admin/scan', { method: 'POST', body: { payload } });
  assert(res.data.result === 'admitted', 'B admits the check-in guest at the gate');

  // 5. Settings change.
  res = await B.req('/api/admin/settings', {
    method: 'PUT',
    body: { eventName: 'Other Server Bash', venueName: 'B Venue' },
  });
  assert(res.status === 200, 'B updates settings');

  // 6. Passcode change (B's own session is re-issued by the route).
  res = await B.req('/api/admin/passcode', {
    method: 'POST',
    body: { currentPasscode: PASSCODE, newPasscode: NEW_PASSCODE },
  });
  assert(res.status === 200, 'B changes the passcode');

  // 7. New guest on B.
  res = await B.req('/api/admin/guests', {
    method: 'POST',
    body: { name: 'B New Guest', email: 'bnew@example.com' },
  });
  assert(res.status === 201, 'B adds a new guest');
  const bNew = res.data.guest;

  // ---- A's in-flight scan now finishes and saves. -------------------
  // A's snapshot was taken before most of B's writes. Its save must
  // three-way merge into the database, not overwrite B's work.
  // Note: B changed the passcode, which bumped sessionVersion in the
  // database. A's in-flight request was authorised when it started;
  // its save must still land (merged), and the NEXT A request with the
  // old cookie correctly gets 401 until A signs in with the new
  // passcode. That rejection is correct security behaviour.
  res = await staleScanPromise;
  assert(res.status === 200, `A in-flight scan is accepted (got ${res.status})`);
  assert(res.data.result === 'invalid', 'A in-flight scan is an invalid pass');

  // Fresh login on A with the new passcode proves the change landed.
  res = await A.req('/api/admin/login', {
    method: 'POST',
    body: { passcode: NEW_PASSCODE },
    auth: false,
  });
  assert(res.status === 200, 'A accepts the new passcode after B change');

  // A adds its own guest. The pass counter merge must keep IDs unique
  // against B's new guest, and B's settings/passcode must survive.
  res = await A.req('/api/admin/guests', {
    method: 'POST',
    body: { name: 'A New Guest', email: 'anew@example.com' },
  });
  assert(res.status === 201, 'A adds its own guest after B');
  const aNew = res.data.guest;
  assert(aNew.id !== bNew.id, `pass IDs differ (A ${aNew.id}, B ${bNew.id})`);

  // B saves unrelated activity. A's guest must survive that too.
  res = await B.req('/api/admin/scan', { method: 'POST', body: { payload: 'more-junk' } });
  assert(res.status === 200, 'B unrelated scan succeeds');

  // ---- Prove it from the shared database file. ----------------------
  const db = readDb();
  const byId = new Map(db.guests.map((g) => [g.id, g]));

  const revokeTarget = byId.get(ids['Revoke Target'].id);
  assert(revokeTarget && revokeTarget.revokedAt, 'DB: B revoke survived A stale save');
  assert(!byId.has(ids['Delete Target'].id), 'DB: B delete survived A stale save');
  const editTarget = byId.get(ids['Edit Target'].id);
  assert(editTarget && editTarget.name === 'Edited By B' && editTarget.note === 'b-was-here', 'DB: B edit survived A stale save');
  const checkinTarget = byId.get(ids['Checkin Target'].id);
  assert(checkinTarget && checkinTarget.checkedInAt, 'DB: B check-in survived A stale save');
  assert(byId.get(ids['Settings Target'].id), 'DB: untouched guest still present');
  assert(db.settings.eventName === 'Other Server Bash', 'DB: B settings name survived');
  assert(db.settings.venueName === 'B Venue', 'DB: B settings venue survived');
  assert(db.admin.passcodeHash && db.admin.passcodeHash.length > 20, 'DB: B passcode hash saved');
  assert(byId.has(bNew.id), 'DB: B new guest survived');
  assert(byId.has(aNew.id), 'DB: A new guest survived');
  const allIds = new Set(db.guests.map((g) => g.id));
  assert(allIds.size === db.guests.length, 'DB: no duplicate pass IDs');
  assert(db.guests.length === 6, `DB: exactly 6 guests remain (got ${db.guests.length})`);

  // ---- Behaviour checks through the APIs. ---------------------------
  // A's rescan of B's checked-in guest is denied, not admitted again.
  // (A signed in with the new passcode above.)
  res = await A.req('/api/admin/scan', { method: 'POST', body: { payload } });
  assert(res.data.result === 'already_checked_in', 'A rescan of B check-in is denied');

  // The revoked guest is denied at A's gate.
  const revokeToken = ids['Revoke Target'].token;
  res = await A.req('/api/admin/scan', { method: 'POST', body: { payload: revokeToken } });
  assert(res.data.result === 'revoked', 'A denies the guest B revoked');

  // Public event reflects B's settings on both servers.
  res = await A.req('/api/event', { auth: false });
  assert(res.data.event.eventName === 'Other Server Bash', 'A public event shows B settings');
  res = await B.req('/api/event', { auth: false });
  assert(res.data.event.eventName === 'Other Server Bash', 'B public event shows B settings');

  // New passcode works, old one fails, on A.
  res = await A.req('/api/admin/login', { method: 'POST', body: { passcode: PASSCODE }, auth: false });
  assert(res.status === 401, 'old passcode rejected after B change');
  res = await A.req('/api/admin/login', { method: 'POST', body: { passcode: NEW_PASSCODE }, auth: false });
  assert(res.status === 200, 'new passcode accepted after B change');

  // A sees B's new guest and B sees A's new guest.
  res = await A.req('/api/admin/guests');
  assert(res.data.guests.some((g) => g.id === bNew.id), 'A lists B new guest');
  res = await B.req('/api/admin/guests');
  assert(res.data.guests.some((g) => g.id === aNew.id), 'B lists A new guest');

  console.log(`TWO-PROCESS TEST: ${checks} checks passed, 0 failures`);
}

run()
  .catch((error) => {
    console.error(error.message);
    if (outA.trim()) console.error(`\nServer A output:\n${outA.slice(-2000)}`);
    if (outB.trim()) console.error(`\nServer B output:\n${outB.slice(-2000)}`);
    process.exitCode = 1;
  })
  .finally(() => {
    for (const p of procs) {
      try { p.kill(); } catch { /* ignore */ }
    }
    fs.rmSync(DIR, { recursive: true, force: true });
  });
