import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';

const COLORS = {
  cream: '#FFF3D6',
  creamDeep: '#FFE7A0',
  forest: '#132019',
  ink: '#132019',
  orange: '#FF5A1F',
  orangeDark: '#D43A0A',
  gold: '#FFD23F',
  muted: '#75644E',
  soft: '#D7CDBD',
  white: '#FFFFFF',
};

const PAGE = { width: 595.28, height: 419.53 };
const ASSETS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'assets');

function readAsset(name) {
  try {
    return fs.readFileSync(path.join(ASSETS_DIR, name));
  } catch {
    return null;
  }
}

const PASS_IMAGES = {
  chicken: readAsset('pass-chicken.jpg'),
  poster: readAsset('pass-poster.jpg'),
};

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
  if (start && end) return `${start} – ${end}`;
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

  // A scanned QR from a pass can be JSON with the guest details.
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

  // Also accept a pass link, so pasted links work too.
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

  // Or a plain pass code typed by staff.
  if (/^[A-Za-z0-9_-]{8,64}$/.test(value)) {
    return { token: value };
  }

  return { token: null };
}

function fitFontSize(doc, text, font, maxWidth, maxHeight, startSize, minSize) {
  let size = startSize;
  while (size > minSize) {
    doc.font(font).fontSize(size);
    const height = doc.heightOfString(text, { width: maxWidth, lineGap: 0 });
    if (height <= maxHeight) break;
    size -= 1;
  }
  return size;
}

function drawCenteredText(doc, text, centerX, y, options = {}) {
  doc.font(options.font || 'Helvetica').fontSize(options.size || 9);
  const width = doc.widthOfString(text);
  doc.fillColor(options.color || COLORS.cream).text(text, centerX - width / 2, y, { lineBreak: false });
}

function drawImageCard(doc, buffer, x, y, w, h, radius = 8) {
  doc.save();
  doc.roundedRect(x + 2.5, y + 2.5, w, h, radius).fill(COLORS.ink);
  doc.restore();

  doc.save();
  doc.roundedRect(x, y, w, h, radius).clip();
  if (buffer) {
    doc.image(buffer, x, y, { width: w, height: h });
  } else {
    doc.rect(x, y, w, h).fill(COLORS.gold);
  }
  doc.restore();

  doc.save();
  doc.roundedRect(x, y, w, h, radius).lineWidth(1.6).strokeColor(COLORS.ink).stroke();
  doc.restore();
}

async function drawPassPage(doc, guest, settings) {
  doc.addPage({ size: [PAGE.width, PAGE.height], margin: 0 });

  const W = PAGE.width;
  const H = PAGE.height;
  const mainRight = 246;
  const loreRight = 424;
  const loreCenter = (mainRight + loreRight) / 2;
  const stubCenter = (loreRight + W) / 2;
  const eventName = settings.eventName || 'BBQ Party';

  doc.save();
  doc.roundedRect(0, 0, W, H, 22).clip();

  // Three bold panels: guest details, event artwork, and the QR stub.
  doc.rect(0, 0, mainRight, H).fill(COLORS.cream);
  doc.rect(mainRight, 0, loreRight - mainRight, H).fill('#FFE9AD');
  doc.rect(loreRight, 0, W - loreRight, H).fill(COLORS.forest);
  doc.rect(0, 0, mainRight, 10).fill(COLORS.orange);
  doc.rect(loreRight, 0, W - loreRight, 8).fill(COLORS.orange);

  // Soft decorative circles behind the main details.
  doc.save();
  doc.opacity(0.08);
  doc.circle(228, 36, 62).fill(COLORS.orange);
  doc.circle(8, H - 14, 52).fill(COLORS.gold);
  doc.restore();

  /* ------------------------------ Main details ----------------------------- */
  doc.roundedRect(18, 24, 112, 18, 9).fill(COLORS.orange);
  drawCenteredText(doc, 'GUEST PASS', 74, 30.5, { font: 'Helvetica-Bold', size: 6.5, color: '#FFF8EC' });

  doc.font('Helvetica-Bold').fontSize(6.8).fillColor(COLORS.muted).text('YOU ARE INVITED TO', 18, 52, {
    characterSpacing: 0.8,
  });

  const nameSize = fitFontSize(doc, eventName, 'Helvetica-Bold', 210, 46, 23, 14);
  doc.font('Helvetica-Bold').fontSize(nameSize).fillColor(COLORS.ink).text(eventName, 18, 66, {
    width: 210,
    lineGap: -3,
  });

  doc.font('Helvetica-Bold').fontSize(6.8).fillColor(COLORS.orangeDark).text('ADMIT (WITH HONOURS)', 18, 123, {
    characterSpacing: 0.7,
  });

  const guestName = guest.name || 'Guest';
  const guestSize = fitFontSize(doc, guestName, 'Helvetica-Bold', 210, 62, 30, 15);
  doc.font('Helvetica-Bold').fontSize(guestSize).fillColor(COLORS.ink).text(guestName, 18, 136, {
    width: 210,
    lineGap: -3,
  });

  // Date and time card.
  doc.roundedRect(18, 212, 210, 48, 10).fill('#FFE7A0');
  doc.font('Helvetica-Bold').fontSize(6).fillColor(COLORS.muted).text('DATE', 30, 221, { characterSpacing: 0.8 });
  doc
    .font('Helvetica-Bold')
    .fontSize(9)
    .fillColor(COLORS.ink)
    .text(formatEventDate(settings.date, 'short'), 30, 233, { width: 104, lineGap: -1 });
  doc.font('Helvetica-Bold').fontSize(6).fillColor(COLORS.muted).text('TIME', 148, 221, { characterSpacing: 0.8 });
  doc.font('Helvetica-Bold').fontSize(8.2).fillColor(COLORS.ink).text(formatTimeRange(settings), 148, 233, {
    width: 74,
    lineGap: -1,
  });

  // Venue.
  const venue = settings.venueName || settings.address || 'Location to be announced';
  doc.font('Helvetica-Bold').fontSize(6).fillColor(COLORS.muted).text('WHERE', 18, 271, { characterSpacing: 0.8 });
  doc.font('Helvetica-Bold').fontSize(8.4).fillColor(COLORS.ink).text(venue, 18, 282, {
    width: 210,
    height: 13,
    ellipsis: true,
    lineGap: -1,
  });
  if (settings.address && settings.address !== venue) {
    doc.font('Helvetica').fontSize(6.8).fillColor(COLORS.muted).text(settings.address, 18, 296, {
      width: 210,
      height: 11,
      ellipsis: true,
      lineGap: -1,
    });
  }

  // Rule printed on the pass.
  const rule = settings.passNote || 'One pass per guest. One scan only. No pass, no entry.';
  const ruleSize = fitFontSize(doc, rule, 'Helvetica', 210, 42, 7.2, 6);
  doc.font('Helvetica').fontSize(ruleSize).fillColor(COLORS.muted).text(rule, 18, 314, {
    width: 210,
    height: 44,
    ellipsis: true,
    lineGap: 1.2,
  });

  drawCenteredText(doc, 'NO PASS, NO ENTRY.', 18 + 105, 388, {
    font: 'Helvetica-Bold',
    size: 6.8,
    color: COLORS.orangeDark,
  });

  /* ------------------------------- Event artwork panel ---------------------------- */
  drawCenteredText(doc, 'EVENT ARTWORK', loreCenter, 22, {
    font: 'Helvetica-Bold',
    size: 7.2,
    color: COLORS.ink,
  });

  const imgW = 75;
  const imgH = 100;
  const imgY = 44;
  const imgX1 = loreCenter - imgW - 4;
  const imgX2 = loreCenter + 4;

  drawImageCard(doc, PASS_IMAGES.chicken, imgX1, imgY, imgW, imgH);
  drawImageCard(doc, PASS_IMAGES.poster, imgX2, imgY, imgW, imgH);

  drawCenteredText(doc, 'THE MANAGER', imgX1 + imgW / 2, 151, {
    font: 'Helvetica-Bold',
    size: 6.4,
    color: COLORS.ink,
  });
  drawCenteredText(doc, 'WITH A HUMAN FACE', imgX1 + imgW / 2, 160, {
    font: 'Helvetica-Bold',
    size: 4.9,
    color: COLORS.orangeDark,
  });  drawCenteredText(doc, 'GRILL MASTER', imgX2 + imgW / 2, 151, {
    font: 'Helvetica-Bold',
    size: 6.4,
    color: COLORS.ink,
  });
  drawCenteredText(doc, 'ON THE GRILL', imgX2 + imgW / 2, 160, {
    font: 'Helvetica-Bold',
    size: 4.9,
    color: COLORS.orangeDark,
  });

  doc.save();
  doc.opacity(0.5).dash(2, { space: 3 }).moveTo(loreCenter - 72, 172).lineTo(loreCenter + 72, 172).stroke(COLORS.ink);
  doc.restore();

  drawCenteredText(doc, 'THE CHICKEN HAS A FACE.', loreCenter, 182, {
    font: 'Helvetica-Bold',
    size: 8.4,
    color: COLORS.ink,
  });
  doc
    .font('Helvetica')
    .fontSize(6.7)
    .fillColor(COLORS.muted)
    .text('Bring your pass. That is all we ask.', mainRight + 10, 196, {
      width: loreRight - mainRight - 20,
      align: 'center',
    });
  doc
    .font('Helvetica-Bold')
    .fontSize(8.2)
    .fillColor(COLORS.orangeDark)
    .text('One pass. One guest. One entry.', mainRight + 8, 210, {
      width: loreRight - mainRight - 16,
      align: 'center',
    });
  doc
    .font('Helvetica')
    .fontSize(6.7)
    .fillColor(COLORS.muted)
    .text('Do not share it. It only works once.', mainRight + 10, 223, {
      width: loreRight - mainRight - 20,
      align: 'center',
    });

  doc.roundedRect(loreCenter - 61, 240, 122, 19, 9.5).fill(COLORS.ink);
  drawCenteredText(doc, 'NO PASS, NO ENTRY', loreCenter, 246, {
    font: 'Helvetica-Bold',
    size: 5.6,
    color: COLORS.gold,
  });

  drawCenteredText(doc, 'HE IS ON THE GRILL.', loreCenter, 279, {
    font: 'Helvetica-Bold',
    size: 13.5,
    color: COLORS.ink,
  });
  drawCenteredText(doc, 'INSTEAD OF CHICKEN.', loreCenter, 297, {
    font: 'Helvetica-Bold',
    size: 8.6,
    color: COLORS.orangeDark,
  });
  drawCenteredText(doc, 'The poster is a joke. The date is not.', loreCenter, 311, {
    font: 'Helvetica-Oblique',
    size: 6.6,
    color: COLORS.muted,
  });

  doc
    .font('Helvetica-Bold')
    .fontSize(6.6)
    .fillColor(COLORS.ink)
    .text('Real date and time are on the left.', mainRight + 8, 333, {
      width: loreRight - mainRight - 16,
      align: 'center',
      lineGap: 1,
    });

  doc.save();
  doc.opacity(0.5).dash(2, { space: 3 }).moveTo(loreCenter - 72, 360).lineTo(loreCenter + 72, 360).stroke(COLORS.ink);
  doc.restore();

  drawCenteredText(doc, 'NO PASS, NO ENTRY.', loreCenter, 370, {
    font: 'Helvetica-Bold',
    size: 7.4,
    color: COLORS.ink,
  });
  drawCenteredText(doc, 'SEE YOU AT THE GRILL', loreCenter, 383, {
    font: 'Helvetica-Bold',
    size: 5.7,
    color: COLORS.muted,
  });

  /* --------------------------------- QR stub -------------------------------- */
  drawCenteredText(doc, 'SCAN AT THE GATE', stubCenter, 24, {
    font: 'Helvetica-Bold',
    size: 7.4,
    color: COLORS.gold,
  });
  drawCenteredText(doc, 'ONE SCAN ONLY.', stubCenter, 36, {
    font: 'Helvetica-Bold',
    size: 5.5,
    color: COLORS.soft,
  });

  const qrCard = 138;
  const qrSize = 120;
  const qrCardX = stubCenter - qrCard / 2;
  const qrCardY = 55;
  const qrX = stubCenter - qrSize / 2;
  const qrY = qrCardY + (qrCard - qrSize) / 2;

  doc.roundedRect(qrCardX + 3, qrCardY + 3, qrCard, qrCard, 13).fill(COLORS.orange);
  doc.roundedRect(qrCardX, qrCardY, qrCard, qrCard, 13).fill(COLORS.white);

  const qrBuffer = await QRCode.toBuffer(buildQrPayload(guest, eventName), {
    type: 'png',
    width: 600,
    margin: 0,
    errorCorrectionLevel: 'M',
    color: { dark: COLORS.ink, light: '#FFFFFF' },
  });
  doc.image(qrBuffer, qrX, qrY, { width: qrSize, height: qrSize });

  doc.roundedRect(qrCardX, qrCardY, qrCard, qrCard, 13).lineWidth(1.6).strokeColor(COLORS.ink).stroke();

  drawCenteredText(doc, guest.id, stubCenter, 207, {
    font: 'Helvetica-Bold',
    size: 11.5,
    color: COLORS.gold,
  });
  drawCenteredText(doc, 'ADMIT ONE GUEST', stubCenter, 223, {
    font: 'Helvetica-Bold',
    size: 6.2,
    color: '#CDBFA9',
  });

  doc.save();
  doc.opacity(0.45);
  for (let x = qrCardX + 8; x < qrCardX + qrCard - 8; x += 7) {
    doc.circle(x, 246, 1.15).fill(COLORS.gold);
  }
  doc.restore();

  drawCenteredText(doc, 'ONE PASS · ONE GUEST', stubCenter, 258, {
    font: 'Helvetica-Bold',
    size: 6.5,
    color: '#D7CDBD',
  });
  drawCenteredText(doc, 'Valid for one entry only.', stubCenter, 270, {
    font: 'Helvetica',
    size: 6.8,
    color: '#D7CDBD',
  });
  drawCenteredText(doc, 'Smoke & Sizzle BBQ', stubCenter, 282, {
    font: 'Helvetica-Oblique',
    size: 6.6,
    color: COLORS.gold,
  });

  doc
    .font('Helvetica')
    .fontSize(5.9)
    .fillColor('#B9AE9D')
    .text('Keep this pass and show it at the gate.', loreRight + 12, 366, {
      width: W - loreRight - 24,
      align: 'center',
      lineGap: 1,
    });

  // Perforation seams.
  doc.save();
  doc.opacity(0.38).dash(3, { space: 4 });
  doc.moveTo(mainRight, 22).lineTo(mainRight, H - 22).stroke(COLORS.ink);
  doc.moveTo(loreRight, 22).lineTo(loreRight, H - 22).stroke(COLORS.ink);
  doc.restore();

  // Bold ticket outline inside the rounded shape.
  doc.save();
  doc.roundedRect(1.2, 1.2, W - 2.4, H - 2.4, 21).lineWidth(2).strokeColor(COLORS.ink).stroke();
  doc.restore();

  doc.restore();

  // Notches at both seams.
  doc.circle(mainRight, 0, 11).fill('#FFFFFF');
  doc.circle(mainRight, H, 11).fill('#FFFFFF');
  doc.circle(loreRight, 0, 11).fill('#FFFFFF');
  doc.circle(loreRight, H, 11).fill('#FFFFFF');
}

export async function streamPassesPdf(res, guests, settings, filename = 'bbq-passes.pdf') {
  const doc = new PDFDocument({
    autoFirstPage: false,
    margin: 0,
    info: {
      Title: `${settings.eventName || 'BBQ Party'} — Guest passes`,
      Author: settings.hostName || settings.eventName || 'BBQ Party',
    },
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-store');
  doc.pipe(res);

  for (const guest of guests) {
    // eslint-disable-next-line no-await-in-loop
    await drawPassPage(doc, guest, settings);
  }

  if (guests.length === 0) {
    // Keep it a valid PDF, with a simple empty-state page.
    doc.addPage({ size: [PAGE.width, PAGE.height], margin: 0 });
    doc.rect(0, 0, PAGE.width, PAGE.height).fill(COLORS.cream);
    drawCenteredText(doc, 'No passes to print yet.', PAGE.width / 2, PAGE.height / 2 - 20, {
      font: 'Helvetica-Bold',
      size: 20,
      color: COLORS.ink,
    });
    drawCenteredText(doc, 'Add a guest and their personal pass will appear here.', PAGE.width / 2, PAGE.height / 2 + 10, {
      font: 'Helvetica',
      size: 10,
      color: COLORS.muted,
    });
  }

  doc.end();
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
