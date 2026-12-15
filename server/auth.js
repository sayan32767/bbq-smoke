import crypto from 'node:crypto';
import { getPasscodeHash, getSessionVersion, getMailPasscodeHash, getMailVersion } from './store.js';

const COOKIE_NAME = 'bbq_admin';
const SESSION_MS = 12 * 60 * 60 * 1000;

const attempts = new Map();
const MAX_ATTEMPTS = 8;
const ATTEMPT_WINDOW_MS = 10 * 60 * 1000;

function secret() {
  if (process.env.APP_SECRET) return process.env.APP_SECRET;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('APP_SECRET is not set.');
  }
  return 'local-dev-secret-change-me';
}

function passcode() {
  if (process.env.ADMIN_PASSCODE) return process.env.ADMIN_PASSCODE;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('ADMIN_PASSCODE is not set.');
  }
  return 'bbq-admin';
}

function hashPasscode(value) {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(String(value), salt, 32);
  return `scrypt$${salt.toString('base64url')}$${derived.toString('base64url')}`;
}

function verifyHashedPasscode(input, stored) {
  try {
    const [scheme, saltB64, hashB64] = String(stored || '').split('$');
    if (scheme !== 'scrypt' || !saltB64 || !hashB64) return false;
    const salt = Buffer.from(saltB64, 'base64url');
    const expected = Buffer.from(hashB64, 'base64url');
    if (expected.length !== 32) return false;
    const derived = crypto.scryptSync(String(input), salt, 32);
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function sign(value) {
  return crypto.createHmac('sha256', secret()).update(value).digest('base64url');
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

export function isUsingDefaultPasscode() {
  return process.env.NODE_ENV !== 'production' && !hasCustomPasscode();
}

export function hasCustomPasscode() {
  return Boolean(getPasscodeHash()) || Boolean(process.env.ADMIN_PASSCODE);
}

export function checkPasscode(input) {
  const stored = getPasscodeHash();
  if (stored) return verifyHashedPasscode(input, stored);
  return safeEqual(input, passcode());
}

export function makePasscodeHash(value) {
  return hashPasscode(value);
}

const MAIL_COOKIE = 'bbq_mail_unlock';
const MAIL_UNLOCK_MS = 30 * 60 * 1000;

export function hasMailPasscode() {
  return Boolean(getMailPasscodeHash()) || Boolean(process.env.MAIL_PASSPHRASE);
}

export function checkMailPassphrase(input) {
  const stored = getMailPasscodeHash();
  if (stored) return verifyHashedPasscode(input, stored);
  if (process.env.MAIL_PASSPHRASE) return safeEqual(input, process.env.MAIL_PASSPHRASE);
  return false;
}

export function issueMailUnlockCookie(res) {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + MAIL_UNLOCK_MS, v: getMailVersion() })).toString('base64url');
  const value = `${payload}.${sign(payload)}`;
  res.cookie(MAIL_COOKIE, value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' || process.env.COOKIE_SECURE === 'true',
    maxAge: MAIL_UNLOCK_MS,
    path: '/',
  });
}

export function hasValidMailUnlock(req) {
  if (!hasMailPasscode()) return false;
  const raw = req.cookies?.[MAIL_COOKIE];
  if (!raw || typeof raw !== 'string') return false;
  const [payload, signature] = raw.split('.');
  if (!payload || !signature) return false;
  if (!safeEqual(signature, sign(payload))) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    const version = Number.isFinite(Number(data.v)) ? Number(data.v) : 0;
    if (version !== getMailVersion()) return false;
    return typeof data.exp === 'number' && data.exp > Date.now();
  } catch {
    return false;
  }
}

export function requireMailUnlock(req, res, next) {
  if (!hasMailPasscode()) {
    return res.status(503).json({ error: 'Email is not set up. Set a mail passphrase in Event settings first.' });
  }
  if (!hasValidMailUnlock(req)) {
    return res.status(423).json({ error: 'mail_locked' });
  }
  return next();
}

export function currentSessionVersion() {
  return getSessionVersion();
}

export function loginRateLimited(ip) {
  const now = Date.now();
  const record = attempts.get(ip);
  if (!record || record.resetAt < now) return false;
  return record.count >= MAX_ATTEMPTS;
}

export function recordFailedLogin(ip) {
  const now = Date.now();
  const record = attempts.get(ip);
  if (!record || record.resetAt < now) {
    attempts.set(ip, { count: 1, resetAt: now + ATTEMPT_WINDOW_MS });
  } else {
    record.count += 1;
  }
}

export function clearFailedLogins(ip) {
  attempts.delete(ip);
}

export function issueSessionCookie(res) {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + SESSION_MS, v: getSessionVersion() })).toString('base64url');
  const value = `${payload}.${sign(payload)}`;
  res.cookie(COOKIE_NAME, value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' || process.env.COOKIE_SECURE === 'true',
    maxAge: SESSION_MS,
    path: '/',
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(COOKIE_NAME, { httpOnly: true, sameSite: 'lax', path: '/' });
}

export function verifySessionCookie(req) {
  const raw = req.cookies?.[COOKIE_NAME];
  if (!raw || typeof raw !== 'string') return false;
  const [payload, signature] = raw.split('.');
  if (!payload || !signature) return false;
  if (!safeEqual(signature, sign(payload))) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    const version = Number.isFinite(Number(data.v)) ? Number(data.v) : 0;
    if (version !== getSessionVersion()) return false;
    return typeof data.exp === 'number' && data.exp > Date.now();
  } catch {
    return false;
  }
}

export function requireAdmin(req, res, next) {
  if (!verifySessionCookie(req)) {
    return res.status(401).json({ error: 'Your admin session has ended. Please sign in again.' });
  }
  return next();
}
