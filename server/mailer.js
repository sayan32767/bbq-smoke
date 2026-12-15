import { formatEventDate, formatTimeRange } from './passes.js';

// Mail sending is local-only. Nodemailer needs SMTP access, which the
// production host does not give. In production the routes return 404
// and the UI hides every mail control. Local dev (NODE_ENV not
// 'production') keeps the full feature.
export const MAIL_LOCAL_ONLY = process.env.NODE_ENV === 'production';

let nodemailerPromise = null;
async function loadNodemailer() {
  if (!nodemailerPromise) nodemailerPromise = import('nodemailer');
  return (await nodemailerPromise).default;
}

function env(name) {
  const v = String(process.env[name] || '').trim();
  return v === '' ? '' : v;
}

export function mailConfigured() {
  if (MAIL_LOCAL_ONLY) return false;
  return Boolean(smtpHost() && env('SMTP_USER') && env('SMTP_PASS') && mailFrom());
}

function smtpHost() { return env('SMTP_HOST'); }
function smtpPort() {
  const n = Number(env('SMTP_PORT') || '587');
  return Number.isFinite(n) && n > 0 ? n : 587;
}
function smtpSecure() {
  const p = smtpPort();
  if (p === 465) return true;
  const v = env('SMTP_SECURE').toLowerCase();
  return v === 'true' || v === '1';
}
function mailFrom() {
  return env('MAIL_FROM') || env('SMTP_USER');
}

let transporter = null;
async function getTransporter() {
  if (transporter) return transporter;
  const nodemailer = await loadNodemailer();
  transporter = nodemailer.createTransport({
    host: smtpHost(),
    port: smtpPort(),
    secure: smtpSecure(),
    auth: { user: env('SMTP_USER'), pass: env('SMTP_PASS') },
  });
  return transporter;
}

export async function verifyMailer() {
  if (!mailConfigured()) return { ok: false, error: 'Mail settings are missing on the server. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and MAIL_FROM.' };
  try {
    await (await getTransporter()).verify();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: 'Could not connect to the mail server. Check the SMTP settings.' };
  }
}

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function eventLocation(settings) {
  const name = String(settings.venueName || '').trim();
  const address = String(settings.address || '').trim();
  if (name && address && name !== address) return `${name}, ${address}`;
  return name || address || 'Location to be announced';
}

// Gmail summary card data. Gmail Android builds the card at the top
// only from hidden labels (JSON-LD) inside the mail. The visible
// table below is not enough. Times use India time (+05:30). Only
// the date and times go in. No pass code goes in. Google rejects
// JSON-LD that holds a personal code.
function isoLocal(date, time, fallback) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(date || '') ? date : '2026-12-20';
  const t = /^([01]\d|2[0-3]):[0-5]\d$/.test(time || '') ? time : fallback;
  return `${d}T${t}:00+05:30`;
}

function parseAddress(settings) {
  // Split the stored address. Fall back to the full line if it fails.
  const raw = String(settings.address || '').trim();
  const pin = raw.match(/\b(\d{6})\b/);
  const postalCode = pin ? pin[1] : '';
  const street = raw ? raw.replace(/\s*\d{6}\s*$/, '') : '';
  const locality = street.includes('Kolkata') ? 'Kolkata' : '';
  const region = /West Bengal/i.test(raw) ? 'West Bengal' : '';
  return { streetAddress: street || raw || eventLocation(settings), addressLocality: locality, addressRegion: region, postalCode, addressCountry: 'IN' };
}

export function gmailEventJsonLd({ guest, settings, passUrl }) {
  const addr = parseAddress(settings);
  const placeName = String(settings.venueName || '').trim() || eventLocation(settings);
  // Shape follows Google's EventReservation example exactly:
  // http://schema.org, action with name+url, ticketToken.
  // We use only the pass ID in ticketToken, never the secret token.
  const data = {
    '@context': 'http://schema.org',
    '@type': 'EventReservation',
    reservationNumber: guest.id,
    reservationStatus: 'http://schema.org/Confirmed',
    underName: { '@type': 'Person', name: guest.name },
    reservationFor: {
      '@type': 'Event',
      name: settings.eventName || 'Smoke & Sizzle BBQ',
      startDate: isoLocal(settings.date, settings.startTime, '08:00'),
      endDate: isoLocal(settings.date, settings.endTime, '21:00'),
      url: passUrl || undefined,
      image: passUrl ? `${passUrl.replace(/\/+$/, '')}/png` : undefined,
      location: {
        '@type': 'Place',
        name: placeName,
        address: {
          '@type': 'PostalAddress',
          streetAddress: addr.streetAddress,
          addressLocality: addr.addressLocality || undefined,
          addressRegion: addr.addressRegion || undefined,
          postalCode: addr.postalCode || undefined,
          addressCountry: addr.addressCountry,
        },
      },
    },
    ticketToken: `qrCode:${guest.id}`,
    ticketNumber: guest.id,
    numSeats: '1',
  };
  if (passUrl) data.action = { '@type': 'ViewAction', name: 'View tickets', url: passUrl };
  return data;
}

export function googleCalendarUrl(settings, passUrl) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(settings.date || '') ? settings.date.replace(/-/g, '') : '';
  if (!date) return '';
  const start = `${date}T${(settings.startTime || '08:00').replace(':', '')}00`;
  const end = `${date}T${(settings.endTime || '21:00').replace(':', '')}00`;
  const title = encodeURIComponent(settings.eventName || 'Smoke & Sizzle BBQ');
  const location = encodeURIComponent(eventLocation(settings));
  const details = encodeURIComponent([
    settings.description || settings.tagline || '',
    'Bring your personal pass. One pass admits one guest, once.',
    passUrl || '',
  ].filter(Boolean).join('\n'));
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${start}/${end}&details=${details}&location=${location}`;
}

export function buildPassEmail({ guest, settings, passUrl, origin }) {
  const eventName = settings.eventName || 'Smoke & Sizzle BBQ';
  const date = formatEventDate(settings.date, 'long');
  const time = formatTimeRange(settings);
  const venue = eventLocation(settings);
  const rule = settings.passNote || 'One pass per guest. One scan only. No pass, no entry.';
  const host = settings.hostName ? `<p style="margin:0 0 8px;color:#75644E;font-size:14px;">Hosted by ${esc(settings.hostName)}</p>` : '';
  const contact = settings.rsvpContact ? `<p style="margin:16px 0 0;color:#75644E;font-size:14px;">Questions? Contact ${esc(settings.rsvpContact)}</p>` : '';
  const mapLink = settings.locationUrl ? `<p style="margin:0 0 16px;"><a href="${esc(settings.locationUrl)}" style="color:#D43A0A;font-weight:700;">Open in maps</a></p>` : '';
  const calendar = googleCalendarUrl(settings, passUrl);
  const calendarLink = calendar ? `<p style="margin:0 0 16px;"><a href="${esc(calendar)}" style="color:#D43A0A;font-weight:700;">Add to Google Calendar</a></p>` : '';
  const subject = `Your pass for ${eventName} — ${guest.id}`;
  const jsonLd = JSON.stringify(gmailEventJsonLd({ guest, settings, passUrl })).replace(/</g, '\\u003c');
  const jsonLdScript = passUrl ? `<script type="application/ld+json">${jsonLd}</script>` : '';
  const text = [
    `Hi ${guest.name},`,
    '',
    `You are invited to ${eventName}.`,
    `Date: ${date}`,
    `Time: ${time}`,
    `Where: ${venue}`,
    `Pass ID: ${guest.id}`,
    `Status: Not used yet`,
    ...(settings.dressCode ? [`Dress code: ${settings.dressCode}`] : []),
    '',
    rule,
    '',
    'Your pass image is attached. Please keep it and show it at the gate.',
    `Pass page: ${passUrl}`,
    ...(calendar ? [`Add to Google Calendar: ${calendar}`] : []),
    ...(settings.locationUrl ? [`Open in maps: ${settings.locationUrl}`] : []),
    '',
    'See you at the grill.',
  ].join('\n');
  const html = `<!doctype html>
<html><head><meta charset="utf-8">${jsonLdScript}</head><body style="margin:0;background:#FFF3D6;font-family:Arial,Helvetica,sans-serif;color:#132019;">
<div style="max-width:600px;margin:0 auto;padding:24px 16px;">
  <div style="background:#132019;border-radius:16px;padding:28px 24px;text-align:center;">
    <p style="margin:0 0 8px;color:#FFD23F;font-size:12px;letter-spacing:2px;font-weight:700;">YOU ARE INVITED</p>
    <h1 style="margin:0;color:#FFF3D6;font-size:30px;line-height:1.15;">${esc(eventName)}</h1>
    <p style="margin:10px 0 0;color:#D7CDBD;font-size:15px;">${esc(date)} · ${esc(time)}</p>
  </div>
  <div style="background:#FFFFFF;border:2px solid #132019;border-radius:16px;padding:24px;margin-top:16px;">
    <p style="margin:0 0 6px;font-size:18px;">Hi <strong>${esc(guest.name)}</strong>,</p>
    ${host}
    <p style="margin:0 0 16px;font-size:15px;line-height:1.5;">Your personal pass image is attached. Keep it and show it at the gate. One pass admits one guest, once.</p>
    <table style="width:100%;border-collapse:collapse;font-size:15px;">
      <tr><td style="padding:8px 0;color:#75644E;width:110px;">Date</td><td style="padding:8px 0;font-weight:700;">${esc(date)}</td></tr>
      <tr><td style="padding:8px 0;color:#75644E;">Time</td><td style="padding:8px 0;font-weight:700;">${esc(time)}</td></tr>
      <tr><td style="padding:8px 0;color:#75644E;">Where</td><td style="padding:8px 0;font-weight:700;">${esc(venue)}</td></tr>
      <tr><td style="padding:8px 0;color:#75644E;">Pass ID</td><td style="padding:8px 0;font-weight:700;">${esc(guest.id)}</td></tr>
      <tr><td style="padding:8px 0;color:#75644E;">Status</td><td style="padding:8px 0;font-weight:700;">Not used yet</td></tr>
      ${settings.dressCode ? `<tr><td style="padding:8px 0;color:#75644E;">Dress code</td><td style="padding:8px 0;font-weight:700;">${esc(settings.dressCode)}</td></tr>` : ''}
    </table>
    ${mapLink}
    ${calendarLink}
    <p style="margin:0 0 16px;background:#FFE7A0;border-radius:10px;padding:12px 14px;font-size:14px;line-height:1.5;"><strong>Rule:</strong> ${esc(rule)}</p>
    <p style="margin:0 0 8px;font-size:14px;">You can also open your pass page here:</p>
    <p style="margin:0 0 16px;"><a href="${esc(passUrl)}" style="display:inline-block;background:#FF5A1F;color:#FFFFFF;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px;border:2px solid #132019;">View my pass</a></p>
    <p style="margin:0;color:#75644E;font-size:13px;line-height:1.5;">Do not share this pass. It works once. If the attachment does not open, use the link above.</p>
    ${contact}
  </div>
  <p style="text-align:center;color:#75644E;font-size:13px;margin:16px 0 0;">See you at the grill.</p>
</div>
</body></html>`;
  return { subject, text, html };
}

export async function sendPassEmail({ guest, settings, passUrl, imageBuffer }) {
  if (MAIL_LOCAL_ONLY) throw new Error('Email sending is local only.');
  if (!mailConfigured()) throw new Error('Mail settings are missing on the server.');
  if (!guest.email) throw new Error('This guest has no email address.');
  const { subject, text, html } = buildPassEmail({ guest, settings, passUrl });
  const safeName = guest.name.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'guest';
  await (await getTransporter()).sendMail({
    from: mailFrom(),
    to: guest.email,
    subject,
    text,
    html,
    attachments: [{ filename: `bbq-pass-${safeName}-${guest.id}.png`, content: imageBuffer, contentType: 'image/png' }],
  });
}
