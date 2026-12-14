import mongoose from 'mongoose';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function assertId(id) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(404, 'Not found');
  return id;
}

export const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Request body/query values can be arrays or objects; only accept plain strings. */
export const str = (v) => (typeof v === 'string' ? v.trim() : '');

export function httpUrl(value, field) {
  const s = str(value);
  if (!s) return '';
  try {
    const u = new URL(s);
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.href;
  } catch {
    /* fall through */
  }
  throw new HttpError(400, `${field} must be a http(s) URL`);
}

const TZ = 'Europe/Riga';

function offsetMs(date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: TZ,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** UTC instant for a wall-clock time in Riga, given as "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm". */
export function rigaToUtc(local) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(str(local));
  if (!m) return null;
  const [, y, mo, d, h = '00', mi = '00'] = m;
  const guess = Date.UTC(+y, mo - 1, +d, +h, +mi);
  const first = guess - offsetMs(new Date(guess));
  return new Date(guess - offsetMs(new Date(first)));
}

export function nextDay(yyyyMmDd) {
  const d = new Date(`${yyyyMmDd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
