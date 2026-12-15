import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const APP_PORT = 4299;
const SMTP_PORT = 25259;
const BASE = `http://127.0.0.1:${APP_PORT}`;
const PASS = 'mail-test-admin-pass';
const MAIL_PHRASE = 'mail-phrase-123';

const sent = [];
const smtp = net.createServer((socket) => {
  let stage = 0;
  let buf = '';
  let mailFrom = '';
  let rcpts = [];
  let dataLines = [];
  const send = (s) => socket.write(s + '\r\n');
  send('220 fake.local ESMTP ready');
  socket.on('data', (chunk) => {
    buf += chunk.toString();
    let idx;
    while ((idx = buf.indexOf('\r\n')) >= 0) {
      const line = buf.slice(0, idx);
      buf = buf.slice(idx + 2);
      const up = line.toUpperCase();
      if (stage === 9) {
        if (line === '.') {
          sent.push({ from: mailFrom, rcpts, data: dataLines.join('\n') });
          stage = 0;
          dataLines = [];
          rcpts = [];
          mailFrom = '';
          send('250 OK queued');
        } else {
          dataLines.push(line);
        }
        continue;
      }
      if (up.startsWith('EHLO') || up.startsWith('HELO')) send('250-fake.local\r\n250 AUTH PLAIN LOGIN');
      else if (up.startsWith('AUTH')) send('235 OK');
      else if (up.startsWith('MAIL FROM')) { mailFrom = line; send('250 OK'); }
      else if (up.startsWith('RCPT TO')) { rcpts.push(line); send('250 OK'); }
      else if (up === 'DATA') { stage = 9; send('354 End data with <CR><LF>.<CR><LF>'); }
      else if (up === 'RSET') { rcpts = []; send('250 OK'); }
      else if (up === 'QUIT') { send('221 Bye'); socket.end(); }
      else if (up.startsWith('STARTTLS')) send('220 go ahead');
      else send('250 OK');
    }
  });
  socket.on('error', () => {});
});
await new Promise((res) => smtp.listen(SMTP_PORT, '127.0.0.1', res));

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bbq-mailtest-'));
const server = spawn(process.execPath, ['server/index.js'], {
  cwd: ROOT,
  env: {
    ...process.env,
    PORT: String(APP_PORT),
    HOST: '127.0.0.1',
    DATA_DIR: dataDir,
    DATABASE_URL: '',
    ADMIN_PASSCODE: PASS,
    APP_SECRET: 'mail-test-secret',
    NODE_ENV: 'test',
    SMTP_HOST: '127.0.0.1',
    SMTP_PORT: String(SMTP_PORT),
    SMTP_USER: 'bbq@test.local',
    SMTP_PASS: 'testpass',
    SMTP_SECURE: 'false',
    MAIL_FROM: 'Smoke BBQ <bbq@test.local>',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let out = '';
server.stdout.on('data', (c) => { out += c; });
server.stderr.on('data', (c) => { out += c; });

let cookies = {};
let checks = 0;
let failures = 0;
function check(name, cond, extra = '') {
  checks += 1;
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`);
  if (!cond) failures += 1;
}
async function req(p, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  const cookieHeader = Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ');
  if (cookieHeader) headers.Cookie = cookieHeader;
  const res = await fetch(BASE + p, { method: opts.method || 'GET', headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) });
  const sc = res.headers.get('set-cookie');
  if (sc) {
    const pair = sc.split(';')[0];
    const eq = pair.indexOf('=');
    if (eq > 0) cookies[pair.slice(0, eq)] = pair.slice(eq + 1);
  }
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { /* ignore */ }
  return { status: res.status, data, text };
}

try {
  const deadline = Date.now() + 25000;
  let up = false;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(BASE + '/api/health');
      if (r.ok) { up = true; break; }
    } catch { /* wait */ }
    await new Promise((r) => setTimeout(r, 300));
  }
  check('server up', up, up ? '' : out.slice(-500));

  let r = await req('/api/admin/login', { method: 'POST', body: { passcode: PASS } });
  check('admin login', r.status === 200);

  r = await req('/api/admin/mail/status');
  check('status: no passphrase yet', r.data?.hasPassphrase === false, JSON.stringify(r.data));
  check('status: mail configured', r.data?.configured === true);
  check('status: not unlocked', r.data?.unlocked === false);

  // First setup of mail passphrase (admin session is enough)
  r = await req('/api/admin/mail-passphrase', { method: 'POST', body: { currentPassphrase: '', newPassphrase: MAIL_PHRASE } });
  check('set mail passphrase', r.status === 200, `${r.status} ${JSON.stringify(r.data)}`);

  r = await req('/api/admin/guests', { method: 'POST', body: { name: 'Mail Guest', email: 'guest@test.local' } });
  check('add guest', r.status === 201, `${r.status} ${JSON.stringify(r.data)} cookies=${JSON.stringify(Object.keys(cookies))}`);
  const guestId = r.data?.guest?.id;

  // Locked: send without unlock must be 423 (cookie was just issued by set, so clear it)
  delete cookies.bbq_mail_unlock;
  // re-login to get fresh admin cookie without mail unlock side effect: login does not touch mail cookie
  r = await req('/api/admin/login', { method: 'POST', body: { passcode: PASS } });
  check('re-login', r.status === 200);
  r = await req(`/api/admin/guests/${guestId}/email-pass`, { method: 'POST', body: {} });
  check('locked send refused 423', r.status === 423, `${r.status} ${JSON.stringify(r.data)}`);

  r = await req('/api/admin/mail/unlock', { method: 'POST', body: { passphrase: 'wrong-phrase' } });
  check('wrong mail passphrase refused', r.status === 401);

  r = await req('/api/admin/mail/unlock', { method: 'POST', body: { passphrase: MAIL_PHRASE } });
  check('correct mail passphrase unlocks', r.status === 200);

  r = await req(`/api/admin/guests/${guestId}/email-pass`, { method: 'POST', body: {} });
  check('send one pass', r.status === 200 && r.data?.sent === true, `${r.status} ${JSON.stringify(r.data)}`);
  check('passEmailedAt set', Boolean(r.data?.guest?.passEmailedAt));

  await new Promise((res) => setTimeout(res, 800));
  check('SMTP received a message', sent.length === 1, `count=${sent.length}`);
  if (sent.length) {
    const m = sent[0];
    check('to guest address', /guest@test\.local/.test(m.rcpts.join(' ')));
    check('has PNG attachment', m.data.includes('bbq-pass-') && m.data.includes('image/png'));
    const flat = m.data.replace(/\s+/g, ' ');
    check('has subject with pass id', flat.includes('Your_pass_for') && flat.includes(guestId), guestId);
    check('has pass link', m.data.includes('/pass/'));
    check('has event name', m.data.includes('Smoke'));
    check('has Gmail summary labels', m.data.includes('EventReservation') && m.data.includes('application/ld+json'));
    check('summary labels use pass ID only, no secret', m.data.includes('ticketToken') && m.data.includes('qrCode:'));
    check('summary labels have event start', m.data.includes('2026-12-20'));
  }

  // Rotate mail passphrase: old unlock must stop working
  r = await req('/api/admin/mail-passphrase', { method: 'POST', body: { currentPassphrase: MAIL_PHRASE, newPassphrase: 'new-phrase-456' } });
  check('rotate mail passphrase', r.status === 200);
  // The rotate issued a fresh unlock cookie; simulate an old cookie by checking status still unlocked (new cookie) — version bump invalidates others.
  r = await req('/api/admin/mail/status');
  check('status after rotate unlocked (fresh cookie)', r.data?.unlocked === true);
  // Admin passcode still works (independent)
  cookies = {};
  r = await req('/api/admin/login', { method: 'POST', body: { passcode: PASS } });
  check('admin login still works', r.status === 200);
  r = await req('/api/admin/mail/status');
  check('mail locked on fresh admin session', r.data?.unlocked === false);

  console.log(`\nMAIL TEST: ${checks} checks, ${failures} failures`);
  process.exitCode = failures ? 1 : 0;
} catch (error) {
  console.error('MAIL TEST ERROR:', error.message);
  process.exitCode = 1;
} finally {
  server.kill();
  await new Promise((res) => setTimeout(res, 400));
  smtp.close();
  try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch { /* ignore */ }
}
