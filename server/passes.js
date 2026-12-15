import QRCode from 'qrcode';

// Pass image size. Tall portrait card. 1080 x 1536 pixels.
export const PASS_IMAGE = { width: 1080, height: 1536 };

const C = {
  cream: '#FFF3D6',
  creamDeep: '#FFE7A0',
  forest: '#132019',
  ink: '#132019',
  orange: '#FF5A1F',
  orangeDark: '#D43A0A',
  gold: '#FFD23F',
  muted: '#75644E',
  soft: '#D7CDBD',
  lightMuted: '#B9AE9D',
  white: '#FFFFFF',
};

const FONT = "Arial, 'Helvetica Neue', Helvetica, sans-serif";

export function formatEventDate(dateString, style = 'long') {
  if (!dateString || !/^\d{4}-\d{2}-\d{2}$/.test(dateString)) return 'Date to be announced';
  const [year, month, day] = dateString.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const options =
    style === 'short'
      ? { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }
      : { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' };
  return new Intl.DateTimeFormat('en-US', options).format(date);
}

export function formatTime(timeString) {
  if (!timeString || !/^\d{2}:\d{2}$/.test(timeString)) return '';
  const [hour, minute] = timeString.split(':').map(Number);
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${displayHour}:${String(minute).padStart(2, '0')} ${suffix}`;
}

export function formatTimeRange(settings) {
  const start = formatTime(settings.startTime);
  const end = formatTime(settings.endTime);
  if (!start && !end) return 'Time to be announced';
  if (start && end) return `${start} - ${end}`;
  return start || end;
}

export function buildQrPayload(guest, eventName) {
  return JSON.stringify({
    v: 1,
    event: eventName || 'BBQ Party',
    id: guest.id,
    name: guest.name,
    token: guest.token,
  });
}

export function parseScanPayload(raw) {
  if (typeof raw !== 'string') return { token: null };
  const value = raw.trim();
  if (!value || value.length > 1200) return { token: null };

  if (value.startsWith('{')) {
    try {
      const data = JSON.parse(value);
      const token = typeof data.token === 'string' ? data.token : typeof data.pass === 'string' ? data.pass : typeof data.t === 'string' ? data.t : null;
      if (token) return { token: token.trim(), embedded: data };
    } catch {
      return { token: null };
    }
    return { token: null };
  }

  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      const match = url.pathname.match(/\/pass\/([^/]+)\/?$/);
      if (match) return { token: decodeURIComponent(match[1]) };
    } catch {
      return { token: null };
    }
    return { token: null };
  }

  if (/^[A-Za-z0-9_-]{8,64}$/.test(value)) {
    return { token: value };
  }

  return { token: null };
}

// ---- small text helpers for the image ----

function escXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// Rough width estimate so long names shrink instead of spilling out.
function fitSize(text, start, min, maxWidth, bold = true) {
  const factor = bold ? 0.62 : 0.56;
  let size = start;
  while (size > min && String(text).length * size * factor > maxWidth) size -= 2;
  return size;
}

function wrapText(text, maxChars) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    if (!line) line = word;
    else if ((line + ' ' + word).length <= maxChars) line += ' ' + word;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}

function tspanLines(lines, x, firstY, lineHeight, fill, size, weight = 400, anchor = 'start', spacing = 0) {
  return lines
    .map((line, i) => `<text x="${x}" y="${firstY + i * lineHeight}" text-anchor="${anchor}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" letter-spacing="${spacing}" fill="${fill}">${escXml(line)}</text>`)
    .join('');
}

async function loadResvg() {
  try {
    const mod = await import('@resvg/resvg-js');
    return mod.Resvg || mod.default?.Resvg || mod.default;
  } catch {
    return null;
  }
}

function buildPassSvg({ guest, settings, qrDataUrl }) {
  const W = PASS_IMAGE.width;
  const H = PASS_IMAGE.height;
  const edge = 64;
  const contentW = W - edge * 2;
  const cx = W / 2;
  const eventName = settings.eventName || 'BBQ Party';
  const guestName = guest.name || 'Guest';
  const venue = settings.venueName || settings.address || 'Location to be announced';
  const addressLine = settings.address && settings.address !== venue ? settings.address : '';
  const statusLine = guest.checkedInAt ? 'Status: Already used' : 'Status: Not used yet - Admit one guest';
  const rule = settings.passNote || 'One pass per guest. One scan only. No pass, no entry.';

  const stubTop = 940;

  const eventSize = fitSize(eventName, 64, 36, contentW);
  const guestSize = fitSize(guestName, 76, 40, contentW);
  const venueSize = fitSize(venue, 32, 24, contentW);

  const venueLines = wrapText(venue, 36);
  const addressLines = addressLine ? wrapText(addressLine, 42) : [];
  const ruleLines = wrapText(rule, 46);

  // WHERE label is at y=600. First venue line is at 640.
  // Each next line steps down by its line height. No overlap.
  let y = 640;
  const venueBlock = [];
  venueLines.forEach((line, i) => {
    venueBlock.push(`<text x="${edge}" y="${y + i * 38}" font-family="${FONT}" font-size="${venueSize}" font-weight="700" fill="${C.ink}">${escXml(line)}</text>`);
  });
  y += venueLines.length * 38;
  addressLines.forEach((line, i) => {
    venueBlock.push(`<text x="${edge}" y="${y + 34 + i * 34}" font-family="${FONT}" font-size="26" fill="${C.muted}">${escXml(line)}</text>`);
  });
  y += addressLines.length ? 34 + addressLines.length * 34 : 0;

  const statusY = y + 46;
  const ruleY = statusY + 44;
  const ruleBlock = ruleLines
    .map((line, i) => `<text x="${edge}" y="${ruleY + i * 36}" font-family="${FONT}" font-size="27" fill="${C.muted}">${escXml(line)}</text>`)
    .join('');

  // QR block: heading, white card, code, ID, footer line.
  // Even gaps: 40px after card before ID, 38px before footer.
  const qrCard = 320;
  const qrCardX = cx - qrCard / 2;
  const qrCardY = stubTop + 110;
  const qrPad = 14;
  const idY = qrCardY + qrCard + 58;
  const footY = idY + 44;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="${C.cream}"/>
<rect width="${W}" height="26" fill="${C.orange}"/>
<rect y="${stubTop}" width="${W}" height="${H - stubTop}" fill="${C.forest}"/>
<circle cx="${W - 20}" cy="80" r="160" fill="${C.orange}" opacity="0.08"/>
<circle cx="20" cy="${stubTop - 20}" r="130" fill="${C.gold}" opacity="0.08"/>

<rect x="${edge}" y="64" width="384" height="48" rx="24" fill="${C.orange}"/>
<text x="${edge + 192}" y="96" text-anchor="middle" font-family="${FONT}" font-size="22" font-weight="700" letter-spacing="3" fill="#FFF8EC">GUEST PASS</text>

<text x="${edge}" y="160" font-family="${FONT}" font-size="22" font-weight="700" letter-spacing="3" fill="${C.muted}">YOU ARE INVITED TO</text>
<text x="${edge}" y="232" font-family="${FONT}" font-size="${eventSize}" font-weight="700" fill="${C.ink}">${escXml(eventName)}</text>

<text x="${edge}" y="302" font-family="${FONT}" font-size="22" font-weight="700" letter-spacing="3" fill="${C.orangeDark}">ADMIT (WITH HONOURS)</text>
<text x="${edge}" y="384" font-family="${FONT}" font-size="${guestSize}" font-weight="700" fill="${C.ink}">${escXml(guestName)}</text>

<rect x="${edge}" y="424" width="${contentW}" height="118" rx="20" fill="${C.creamDeep}"/>
<text x="${edge + 36}" y="462" font-family="${FONT}" font-size="20" font-weight="700" letter-spacing="3" fill="${C.muted}">DATE</text>
<text x="${edge + 36}" y="504" font-family="${FONT}" font-size="32" font-weight="700" fill="${C.ink}">${escXml(formatEventDate(settings.date, 'short'))}</text>
<text x="${edge + 540}" y="462" font-family="${FONT}" font-size="20" font-weight="700" letter-spacing="3" fill="${C.muted}">TIME</text>
<text x="${edge + 540}" y="504" font-family="${FONT}" font-size="30" font-weight="700" fill="${C.ink}">${escXml(formatTimeRange(settings))}</text>

<text x="${edge}" y="600" font-family="${FONT}" font-size="20" font-weight="700" letter-spacing="3" fill="${C.muted}">WHERE</text>
${venueBlock.join('\n')}
<text x="${edge}" y="${statusY}" font-family="${FONT}" font-size="26" font-weight="700" fill="${C.orangeDark}">${escXml(statusLine)}</text>
${ruleBlock}
<text x="${cx}" y="${stubTop - 32}" text-anchor="middle" font-family="${FONT}" font-size="22" font-weight="700" letter-spacing="4" fill="${C.orangeDark}">NO PASS, NO ENTRY.</text>

<line x1="56" y1="${stubTop}" x2="${W - 56}" y2="${stubTop}" stroke="${C.ink}" stroke-width="3" stroke-dasharray="3 12" opacity="0.4"/>
<circle cx="0" cy="${stubTop}" r="28" fill="${C.white}"/>
<circle cx="${W}" cy="${stubTop}" r="28" fill="${C.white}"/>

<text x="${cx}" y="${stubTop + 52}" text-anchor="middle" font-family="${FONT}" font-size="24" font-weight="700" letter-spacing="4" fill="${C.gold}">SCAN AT THE GATE</text>
<text x="${cx}" y="${stubTop + 88}" text-anchor="middle" font-family="${FONT}" font-size="18" font-weight="700" letter-spacing="3" fill="${C.soft}">ONE SCAN ONLY.</text>

<rect x="${qrCardX + 10}" y="${qrCardY + 10}" width="${qrCard}" height="${qrCard}" rx="28" fill="${C.orange}"/>
<rect x="${qrCardX}" y="${qrCardY}" width="${qrCard}" height="${qrCard}" rx="28" fill="${C.white}"/>
<image href="${qrDataUrl}" x="${qrCardX + qrPad}" y="${qrCardY + qrPad}" width="${qrCard - qrPad * 2}" height="${qrCard - qrPad * 2}"/>
<rect x="${qrCardX}" y="${qrCardY}" width="${qrCard}" height="${qrCard}" rx="28" fill="none" stroke="${C.ink}" stroke-width="5"/>

<text x="${cx}" y="${idY}" text-anchor="middle" font-family="${FONT}" font-size="40" font-weight="700" letter-spacing="3" fill="${C.gold}">${escXml(guest.id)}</text>
<text x="${cx}" y="${footY}" text-anchor="middle" font-family="${FONT}" font-size="23" fill="${C.lightMuted}">Keep this pass and show it at the gate.</text>

<rect x="3" y="3" width="${W - 6}" height="${H - 6}" rx="52" fill="none" stroke="${C.ink}" stroke-width="6"/>
</svg>`;
}

async function renderPassSvgToPng(svg) {
  const Resvg = await loadResvg();
  if (!Resvg) throw new Error('Image library is not available on this server.');
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: PASS_IMAGE.width },
    background: C.cream,
    font: { loadSystemFonts: true },
  });
  const rendered = resvg.render();
  return rendered.asPng();
}

export async function renderPassPngBuffer(guest, settings) {
  const qrDataUrl = await QRCode.toDataURL(buildQrPayload(guest, settings.eventName), {
    width: 800,
    margin: 0,
    errorCorrectionLevel: 'M',
    color: { dark: C.ink, light: '#FFFFFF' },
  });
  const svg = buildPassSvg({ guest, settings, qrDataUrl });
  return renderPassSvgToPng(svg);
}

// ZIP (store, no compression) so the admin can download all pass
// images in one file, just like the old bulk PDF.
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();
function crc32(buf) {
  let crc = -1;
  for (let i = 0; i < buf.length; i += 1) crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ buf[i]) & 0xff];
  return (crc ^ -1) >>> 0;
}

export async function renderPassesZipBuffer(guests, settings) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const guest of guests) {
    // eslint-disable-next-line no-await-in-loop
    const data = await renderPassPngBuffer(guest, settings);
    const nameBuf = Buffer.from(passFileName(guest), 'utf8');
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x800, 6); // UTF-8 names
    local.writeUInt16LE(0, 8); // store
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x21, 12); // 1980-01-01
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    parts.push(local, nameBuf, data);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4);
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(0x800, 8);
    cen.writeUInt16LE(0, 10);
    cen.writeUInt16LE(0, 12);
    cen.writeUInt16LE(0x21, 14);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(data.length, 20);
    cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(nameBuf.length, 28);
    cen.writeUInt32LE(offset, 42);
    central.push(cen, nameBuf);
    offset += local.length + nameBuf.length + data.length;
  }
  const centralSize = central.reduce((sum, b) => sum + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(guests.length, 8);
  end.writeUInt16LE(guests.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, ...central, end]);
}

// Backwards-safe names. The app now works with images, not PDF files.
export function passFileName(guest, prefix = 'bbq-pass') {
  const safeName = String(guest.name || 'guest').replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'guest';
  return `${prefix}-${safeName}-${guest.id}.png`;
}

export function buildIcs(settings, origin) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(settings.date) ? settings.date.replace(/-/g, '') : '';
  const start = (settings.startTime || '12:00').replace(':', '') + '00';
  const end = (settings.endTime || '15:00').replace(':', '') + '00';
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const uid = `bbq-${date || 'event'}@${new URL(origin).hostname}`;
  const escape = (value) =>
    String(value || '')
      .replace(/\\/g, '\\\\')
      .replace(/\r?\n/g, '\\n')
      .replace(/,/g, '\\,')
      .replace(/;/g, '\\;');
  const location = [settings.venueName, settings.address].filter(Boolean).join(', ');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Smoke and Sizzle//BBQ Party//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${stamp}`,
    ...(date ? [`DTSTART:${date}T${start}`, `DTEND:${date}T${end}`] : []),
    `SUMMARY:${escape(settings.eventName || 'BBQ Party')}`,
    `DESCRIPTION:${escape(settings.description || settings.tagline || '')}`,
    ...(location ? [`LOCATION:${escape(location)}`] : []),
    ...(settings.locationUrl ? [`URL:${escape(settings.locationUrl)}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return `${lines.join('\r\n')}\r\n`;
}
