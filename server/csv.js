function detectDelimiter(firstLine) {
  const candidates = [',', '\t', ';'];
  let best = ',';
  let bestCount = 0;
  for (const candidate of candidates) {
    let count = 0;
    let inQuotes = false;
    for (const char of firstLine) {
      if (char === '"') inQuotes = !inQuotes;
      else if (char === candidate && !inQuotes) count += 1;
    }
    if (count > bestCount) {
      best = candidate;
      bestCount = count;
    }
  }
  return best;
}

export function parseCsv(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/)[0] || '';
  const delimiter = detectDelimiter(firstLine);

  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const char = clean[i];

    if (inQuotes) {
      if (char === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && clean[i + 1] === '\n') i += 1;
      row.push(field);
      field = '';
      if (row.some((value) => value.trim() !== '')) rows.push(row);
      row = [];
    } else {
      field += char;
    }
  }

  if (field !== '' || row.length > 0) {
    row.push(field);
    if (row.some((value) => value.trim() !== '')) rows.push(row);
  }

  return rows;
}

function normalizeHeader(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function mapHeaders(headerRow) {
  const indexes = {};
  headerRow.forEach((header, index) => {
    const key = normalizeHeader(header);
    if (['name', 'fullname', 'guest', 'guestname', 'attendee', 'attendeename'].includes(key)) indexes.name = index;
    else if (['firstname', 'first'].includes(key)) indexes.firstName = index;
    else if (['lastname', 'last', 'surname'].includes(key)) indexes.lastName = index;
    else if (['email', 'emailaddress', 'mail'].includes(key)) indexes.email = index;
    else if (['phone', 'phonenumber', 'mobile', 'mobilenumber', 'whatsapp', 'contact'].includes(key)) indexes.phone = index;
    else if (['note', 'notes', 'message', 'dietary', 'dietaryrestrictions', 'remarks'].includes(key)) indexes.note = index;
    else if (['duty', 'duties', 'responsibility', 'responsibilities', 'role', 'task', 'assignment'].includes(key)) indexes.duty = index;
  });
  return indexes;
}

export function csvToGuests(text) {
  const rows = parseCsv(text);
  if (rows.length === 0) {
    return { error: 'The CSV file is empty.' };
  }

  const headerIndexes = mapHeaders(rows[0]);
  const hasNameColumn = headerIndexes.name !== undefined || headerIndexes.firstName !== undefined || headerIndexes.lastName !== undefined;

  if (!hasNameColumn) {
    return { error: 'The CSV needs a header row with at least a "name" column. You can also use "first name" and "last name".' };
  }

  const dataRows = rows.slice(1);
  if (dataRows.length === 0) {
    return { error: 'The CSV has a header row but no guests below it.' };
  }

  const guests = [];
  const skipped = [];

  dataRows.forEach((row, index) => {
    const lineNumber = index + 2;
    const cell = (key) => {
      const col = headerIndexes[key];
      return col === undefined || col >= row.length ? '' : String(row[col] || '').trim();
    };

    const first = cell('firstName');
    const last = cell('lastName');
    const name = cell('name') || [first, last].filter(Boolean).join(' ');

    if (!name) {
      skipped.push({ row: lineNumber, name: first || last || 'Unnamed row', reason: 'Missing name' });
      return;
    }
    if (name.length > 80) {
      skipped.push({ row: lineNumber, name: name.slice(0, 40), reason: 'Name is longer than 80 characters' });
      return;
    }

    const email = cell('email');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      skipped.push({ row: lineNumber, name, reason: 'Email address looks invalid' });
      return;
    }

    const phone = cell('phone');
    if (phone.length > 40) {
      skipped.push({ row: lineNumber, name, reason: 'Phone number is longer than 40 characters' });
      return;
    }

    const note = cell('note').slice(0, 200);
    const duty = cell('duty').slice(0, 80);
    guests.push({ name, email: email.toLowerCase(), phone, note, duty });
  });

  return { guests, skipped };
}

function escapeCsv(value) {
  const text = String(value ?? '');
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function guestsToCsv(guests) {
  const header = ['Guest ID', 'Name', 'Email', 'Phone', 'Duty', 'Note', 'Status', 'Checked in at', 'Pass link'];
  const lines = [header.map(escapeCsv).join(',')];

  for (const guest of guests) {
    const status = guest.revokedAt ? 'Revoked' : guest.checkedInAt ? 'Checked in' : 'Waiting';
    lines.push(
      [
        guest.id,
        guest.name,
        guest.email,
        guest.phone,
        guest.duty || '',
        guest.note,
        status,
        guest.checkedInAt || '',
        '',
      ]
        .map(escapeCsv)
        .join(',')
    );
  }

  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
