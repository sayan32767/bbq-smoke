import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 4199;
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'bbq-smoke-'));
const PASSCODE = 'smoke-test-passcode';

let serverOutput = '';
const server = spawn(process.execPath, ['server/index.js'], {
  cwd: ROOT,
  env: {
    ...process.env,
    PORT: String(PORT),
    HOST: '127.0.0.1',
    DATA_DIR: process.env.DATABASE_URL ? '' : DATA_DIR,
    DATABASE_URL: process.env.DATABASE_URL || '',
    ADMIN_PASSCODE: PASSCODE,
    APP_SECRET: 'smoke-test-secret-not-for-production',
    NODE_ENV: 'test',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
server.stdout.on('data', (chunk) => {
  serverOutput += chunk.toString();
});
server.stderr.on('data', (chunk) => {
  serverOutput += chunk.toString();
});

let cookie = '';
let checks = 0;

function assert(condition, message) {
  checks += 1;
  if (!condition) throw new Error(`Assertion failed: ${message}`);
}

function expectEqual(actual, expected, message) {
  checks += 1;
  if (actual !== expected) throw new Error(`Assertion failed: ${message}. Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}.`);
}

async function request(urlPath, { method = 'GET', body, auth = true, raw = false } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth && cookie) headers.Cookie = cookie;
  const response = await fetch(`${BASE}${urlPath}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (raw) return response;
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: response.status, data, headers: response.headers };
}

async function waitForServer() {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const response = await fetch(`${BASE}/api/health`);
      if (response.ok) return;
    } catch {
      // Server still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error('Server did not start in time.');
}

async function run() {
  await waitForServer();

  // Public event is readable without login.
  let res = await request('/api/event', { auth: false });
  expectEqual(res.status, 200, 'public event loads');
  assert(res.data.event.eventName.length > 0, 'event has a name');

  // Admin routes need a session.
  res = await request('/api/admin/guests', { auth: false });
  expectEqual(res.status, 401, 'guest list requires login');

  res = await request('/api/admin/login', { method: 'POST', body: { passcode: 'wrong' }, auth: false });
  expectEqual(res.status, 401, 'wrong passcode is rejected');

  res = await request('/api/admin/login', { method: 'POST', body: { passcode: PASSCODE }, auth: false });
  expectEqual(res.status, 200, 'correct passcode logs in');
  const setCookie = res.headers.get('set-cookie') || '';
  cookie = setCookie.split(';')[0];
  assert(cookie.startsWith('bbq_admin='), 'session cookie is set');

  // Add a guest.
  res = await request('/api/admin/guests', {
    method: 'POST',
    body: { name: 'Maya Fernandes', email: 'maya@example.com', phone: '+1 555 010 1001', note: 'Vegetarian' },
  });
  expectEqual(res.status, 201, 'guest is created');
  const maya = res.data.guest;
  assert(/^BBQ-0001$/.test(maya.id), 'guest ID is sequential');
  assert(maya.token.length >= 12, 'guest gets a random pass token');

  res = await request('/api/admin/guests', {
    method: 'POST',
    body: { name: 'Maya Again', email: 'MAYA@example.com' },
  });
  expectEqual(res.status, 409, 'duplicate email is rejected');

  // Import CSV with duplicates and missing names.
  const csv = [
    'name,email,phone,note',
    'Arjun Mehta,arjun@example.com,+1 555 010 1002,',
    'Sofia Alvarez,sofia@example.com,,Brings dessert',
    'Maya Copy,maya@example.com,,',
    ',noname@example.com,,',
  ].join('\n');
  res = await request('/api/admin/guests/import', { method: 'POST', body: { csv } });
  expectEqual(res.status, 200, 'CSV import runs');
  expectEqual(res.data.importedCount, 2, 'two CSV rows are imported');
  expectEqual(res.data.skippedCount, 2, 'duplicate and missing-name rows are skipped');

  res = await request('/api/admin/guests');
  expectEqual(res.status, 200, 'guest list loads');
  expectEqual(res.data.guests.length, 3, 'three guests exist');
  expectEqual(res.data.stats.waiting, 3, 'three guests are waiting');
  const arjun = res.data.guests.find((guest) => guest.name === 'Arjun Mehta');
  const sofia = res.data.guests.find((guest) => guest.name === 'Sofia Alvarez');
  assert(arjun && sofia, 'imported guests are in the list');

  // Public pass page and image.
  res = await request(`/api/pass/${maya.token}`, { auth: false });
  expectEqual(res.status, 200, 'public pass loads');
  assert(res.data.qrDataUrl.startsWith('data:image/png;base64,'), 'pass includes a QR image');
  expectEqual(res.data.guest.name, 'Maya Fernandes', 'pass shows the guest name');

  let rawRes = await request(`/api/pass/${maya.token}/png`, { auth: false, raw: true });
  expectEqual(rawRes.status, 200, 'single pass image downloads');
  assert((rawRes.headers.get('content-type') || '').includes('image/png'), 'single pass is a PNG image');
  let buffer = Buffer.from(await rawRes.arrayBuffer());
  assert(buffer.subarray(1, 4).toString() === 'PNG', 'single pass image has a PNG header');
  assert(buffer.length > 5000, 'single pass image has content');

  // Scan the exact QR payload encoded in the pass.
  const qrPayload = JSON.stringify({
    v: 1,
    event: 'Smoke & Sizzle BBQ',
    id: maya.id,
    name: maya.name,
    token: maya.token,
  });
  res = await request('/api/admin/scan', { method: 'POST', body: { payload: qrPayload } });
  expectEqual(res.status, 200, 'scan request succeeds');
  expectEqual(res.data.result, 'admitted', 'valid pass is admitted');
  assert(res.data.admitted === true, 'admitted flag is true');
  expectEqual(res.data.stats.checkedIn, 1, 'stats update after admission');

  res = await request('/api/admin/scan', { method: 'POST', body: { payload: qrPayload } });
  expectEqual(res.data.result, 'already_checked_in', 'second scan of same pass is denied');
  assert(res.data.admitted === false, 're-scan is not admitted');

  res = await request('/api/admin/scan', { method: 'POST', body: { payload: 'not-a-real-pass-123456' } });
  expectEqual(res.data.result, 'invalid', 'unknown code is invalid');
  assert(res.data.admitted === false, 'invalid pass is not admitted');

  // Also accept a pasted pass link.
  res = await request('/api/admin/scan', { method: 'POST', body: { payload: `http://localhost/pass/${arjun.token}` } });
  expectEqual(res.data.result, 'admitted', 'pasted pass link is admitted');
  expectEqual(res.data.guest.name, 'Arjun Mehta', 'pass link resolves to the right guest');

  // Manual check-in and undo.
  res = await request(`/api/admin/guests/${encodeURIComponent(sofia.id)}/checkin`, { method: 'POST' });
  expectEqual(res.status, 200, 'manual check-in works');
  expectEqual(res.data.guest.status, 'checked_in', 'guest status changes after manual check-in');
  res = await request(`/api/admin/guests/${encodeURIComponent(sofia.id)}/undo-checkin`, { method: 'POST' });
  expectEqual(res.status, 200, 'undo check-in works');
  expectEqual(res.data.guest.status, 'waiting', 'guest is waiting again after undo');

  // Revoke blocks the pass.
  res = await request(`/api/admin/guests/${encodeURIComponent(sofia.id)}`, { method: 'PATCH', body: { revoked: true } });
  expectEqual(res.status, 200, 'pass can be revoked');
  expectEqual(res.data.guest.status, 'revoked', 'revoked status is set');
  res = await request('/api/admin/scan', { method: 'POST', body: { payload: sofia.token } });
  expectEqual(res.data.result, 'revoked', 'revoked pass is denied');
  res = await request(`/api/pass/${sofia.token}`, { auth: false });
  expectEqual(res.status, 410, 'revoked pass page is blocked');

  // Bulk images ZIP and CSV export.
  rawRes = await request('/api/admin/passes.zip', { raw: true });
  expectEqual(rawRes.status, 200, 'bulk pass images ZIP downloads');
  buffer = Buffer.from(await rawRes.arrayBuffer());
  assert(buffer.subarray(0, 2).toString() === 'PK', 'bulk ZIP has a ZIP header');
  assert(buffer.length > 10000, 'bulk ZIP has content');

  rawRes = await request('/api/admin/guests/export.csv', { raw: true });
  expectEqual(rawRes.status, 200, 'CSV export downloads');
  const exportedCsv = await rawRes.text();
  assert(exportedCsv.includes('Maya Fernandes'), 'CSV export includes guests');
  assert(exportedCsv.includes('/pass/'), 'CSV export includes pass links');

  // Settings update affects public page.
  res = await request('/api/admin/settings', {
    method: 'PUT',
    body: { eventName: 'Backyard Bash', venueName: 'The Lakeside Garden', date: '2026-12-28', startTime: '14:00', endTime: '20:00' },
  });
  expectEqual(res.status, 200, 'settings save');
  res = await request('/api/event', { auth: false });
  expectEqual(res.data.event.eventName, 'Backyard Bash', 'public event reflects new name');
  expectEqual(res.data.event.venueName, 'The Lakeside Garden', 'public event reflects new venue');

  res = await request('/api/admin/settings', { method: 'PUT', body: { locationUrl: 'javascript:alert(1)' } });
  expectEqual(res.status, 400, 'unsafe map link is rejected');
  res = await request('/api/admin/settings', { method: 'PUT', body: { startTime: '21:00', endTime: '20:00' } });
  expectEqual(res.status, 400, 'end time before start time is rejected');

  // Activity log includes gate decisions.
  res = await request('/api/admin/activity');
  expectEqual(res.status, 200, 'activity loads');
  const admitted = res.data.activity.filter((entry) => entry.outcome === 'admitted').length;
  const denied = res.data.activity.filter((entry) => entry.outcome === 'denied').length;
  assert(admitted >= 2, 'activity records admissions');
  assert(denied >= 3, 'activity records denied entries');

  // Logout ends the session.
  res = await request('/api/admin/logout', { method: 'POST' });
  expectEqual(res.status, 200, 'logout works');
  cookie = '';
  res = await request('/api/admin/guests');
  expectEqual(res.status, 401, 'session is gone after logout');

  console.log(`Smoke test passed: ${checks} checks.`);
}

run()
  .catch((error) => {
    console.error(error.message);
    if (serverOutput.trim()) console.error(`\nServer output:\n${serverOutput}`);
    process.exitCode = 1;
  })
  .finally(() => {
    server.kill();
    fs.rmSync(DATA_DIR, { recursive: true, force: true });
  });
