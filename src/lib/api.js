// Mail sending is local-only. Vite replaces import.meta.env.DEV at build time:
// true for `vite dev`, false for the production build served on Render.
export const MAIL_UI_AVAILABLE = import.meta.env.DEV;

export class ApiError extends Error {
  constructor(message, status = 0, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export async function api(path, { method = 'GET', body, signal } = {}) {
  const options = {
    method,
    credentials: 'same-origin',
    headers: {},
    signal,
  };

  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(path, options);
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new ApiError('Could not connect. Check your connection and try again.', 0);
  }

  const contentType = response.headers.get('content-type') || '';
  let data = null;
  if (contentType.includes('application/json')) {
    data = await response.json().catch(() => null);
  }

  if (!response.ok) {
    if (response.status === 401 && path.startsWith('/api/admin') && !path.endsWith('/login')) {
      window.dispatchEvent(new Event('bbq-auth-expired'));
    }
    throw new ApiError(data?.error || `Request failed (${response.status}).`, response.status, data);
  }

  return data;
}

function dateParts(dateString) {
  if (!dateString || !/^\d{4}-\d{2}-\d{2}$/.test(dateString)) return null;
  const [year, month, day] = dateString.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year) return null;
  return date;
}

export function formatDate(dateString, style = 'long') {
  const date = dateParts(dateString);
  if (!date) return 'Date to be announced';
  if (style === 'hero') {
    return new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(date);
  }
  if (style === 'short') {
    return new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(date);
  }
  if (style === 'day') {
    return new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(date);
  }
  if (style === 'monthDay') {
    return new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(date);
  }
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(date);
}

export function formatTime(timeString) {
  if (!timeString || !/^\d{2}:\d{2}$/.test(timeString)) return '';
  const [hour, minute] = timeString.split(':').map(Number);
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${displayHour}:${String(minute).padStart(2, '0')} ${suffix}`;
}

export function formatTimeRange(event) {
  const start = formatTime(event?.startTime);
  const end = formatTime(event?.endTime);
  if (!start && !end) return 'Time to be announced';
  if (start && end) return `${start} – ${end}`;
  return start || end;
}

export function formatDateTime(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function formatTimeOnly(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(date);
}

export function extractPassCode(input) {
  const value = String(input || '').trim();
  if (!value) return '';
  if (value.startsWith('{')) {
    try {
      const data = JSON.parse(value);
      return String(data.token || data.pass || data.t || '').trim();
    } catch {
      return value;
    }
  }
  try {
    if (/^https?:\/\//i.test(value)) {
      const url = new URL(value);
      const match = url.pathname.match(/\/pass\/([^/]+)\/?$/);
      if (match) return decodeURIComponent(match[1]);
    }
  } catch {
    // Fall through and treat the text as a plain code.
  }
  return value;
}

export function eventLocationLabel(event) {
  const name = String(event?.venueName || '').trim();
  const address = String(event?.address || '').trim();
  if (name && address && name !== address) return `${name}, ${address}`;
  return name || address || 'Location to be announced';
}

export function googleCalendarUrl(event, passUrl = '') {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(event?.date || '') ? event.date.replace(/-/g, '') : '';
  if (!date) return '';
  const start = `${date}T${(event.startTime || '08:00').replace(':', '')}00`;
  const end = `${date}T${(event.endTime || '21:00').replace(':', '')}00`;
  const title = encodeURIComponent(event.eventName || 'Smoke & Sizzle BBQ');
  const location = encodeURIComponent(eventLocationLabel(event));
  const details = encodeURIComponent([
    event.description || event.tagline || '',
    'Bring your personal pass. One pass admits one guest, once.',
    passUrl || '',
  ].filter(Boolean).join('\n'));
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${start}/${end}&details=${details}&location=${location}`;
}

export function mapLinkFor(event) {
  const url = String(event?.locationUrl || '').trim();
  if (/^https?:\/\//i.test(url)) return url;
  const place = eventLocationLabel(event);
  if (!place || place === 'Location to be announced') return '';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;
}

export async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.left = '-9999px';
  document.body.appendChild(area);
  area.select();
  document.execCommand('copy');
  document.body.removeChild(area);
}
