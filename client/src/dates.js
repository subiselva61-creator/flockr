const TZ = 'Europe/Riga';

export const fmt = (date, locale, options) => new Intl.DateTimeFormat(locale, { timeZone: TZ, ...options }).format(new Date(date));

export const dayMonth = (date, locale) => fmt(date, locale, { weekday: 'short', day: 'numeric', month: 'short' });
export const time = (date, locale) => fmt(date, locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** "YYYY-MM-DDTHH:mm" in Riga time, the format the organizer form and API use. */
export const toRigaInput = (date) => new Date(date).toLocaleString('sv-SE', { timeZone: TZ }).slice(0, 16).replace(' ', 'T');

const addDays = (day, n) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Turns a date preset into the from/to days the API expects. */
export function presetRange(preset) {
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: TZ });
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  if (preset === 'today') return { from: today, to: today };
  if (preset === 'weekend') {
    // Friday to Sunday; if the weekend has started, what is left of it.
    if (weekday === 0) return { from: today, to: today };
    const from = weekday >= 5 ? today : addDays(today, 5 - weekday);
    return { from, to: addDays(today, 7 - weekday) };
  }
  if (preset === 'week') return { from: today, to: addDays(today, 6) };
  if (preset === 'month') return { from: today, to: addDays(today, 29) };
  return {};
}

/** "Fri 18 Dec · 19:00", or "Until 30 Dec" for exhibitions and other multi-day events. */
export function when(event, locale, t) {
  if (event.multiDay && new Date(event.startsAt) < new Date()) return `${t('until')} ${dayMonth(event.endsAt, locale)}`;
  if (event.multiDay) return `${dayMonth(event.startsAt, locale)} – ${dayMonth(event.endsAt, locale)}`;
  return event.hasTime ? `${dayMonth(event.startsAt, locale)} · ${time(event.startsAt, locale)}` : dayMonth(event.startsAt, locale);
}

/** Downloads an .ics file that phone and desktop calendars understand. */
export function addToCalendar(event) {
  const stamp = (d) => new Date(d).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const escape = (s) => String(s).replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Flockr//EN',
    'BEGIN:VEVENT',
    `UID:${event.id}@flockr`,
    `DTSTAMP:${stamp(Date.now())}`,
    `DTSTART:${stamp(event.startsAt)}`,
    `DTEND:${stamp(event.endsAt)}`,
    `SUMMARY:${escape(event.title)}`,
    `LOCATION:${escape([event.venue, event.address].filter(Boolean).join(', '))}`,
    `URL:${window.location.href}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar' }));
  link.download = 'event.ics';
  link.click();
  URL.revokeObjectURL(link.href);
}
