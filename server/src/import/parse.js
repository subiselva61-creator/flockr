// Pure parsing of LiveRiga pages. Facts (title, dates, place, price, links) plus a hotlinked
// image URL; descriptions are still left on the source site.
import { nextDay, rigaToUtc } from '../util.js';

const SITE = 'https://www.liveriga.com';

const ENTITIES = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”' };

export const decode = (s) =>
  s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
    if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? m;
    const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : m;
  });

const text = (html = '') => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

const CATEGORY = {
  'concerts-classical': 'music',
  'concerts-shows': 'music',
  'opera-ballet': 'theatre',
  'opera-ballet-theatre': 'theatre',
  theatre: 'theatre',
  cinema: 'culture',
  exhibitions: 'art',
  'contemporary-art': 'art',
  'festivals-festivities': 'festival',
  'markets-1': 'market',
  'trade-fairs': 'market',
  sports: 'sport',
};

/** Event page paths on a listing page. */
export const parseListing = (html) => [
  ...new Set([...html.matchAll(/<a class="card card-item"\s+href="(\/en\/visit\/events\/[^"?#]+)"/g)].map((m) => m[1])),
];

export const pageCount = (html) => Number(/class="pages">\s*\d+\s+from\s+(\d+)/.exec(html)?.[1]) || 1;

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = (n) => String(n).padStart(2, '0');

/** Without an end time a performance is assumed to last two hours. */
function occurrence(day, start, end, lastDay = day) {
  const startsAt = rigaToUtc(`${day}T${start || '00:00'}`);
  let endsAt;
  if (end) endsAt = rigaToUtc(`${lastDay}T${end}`);
  else if (start && lastDay === day) endsAt = new Date(startsAt.getTime() + 2 * 3_600_000);
  else endsAt = new Date(rigaToUtc(`${nextDay(lastDay)}T00:00`).getTime() - 60_000);
  if (endsAt <= startsAt) endsAt = new Date(endsAt.getTime() + 86_400_000); // runs past midnight
  return { startsAt, endsAt, hasTime: Boolean(start) };
}

function parseDates(body, aside) {
  const block = /<div class="event-place[^"]*">([\s\S]*?)<\/div>/.exec(body)?.[1];
  const blockText = text(block);
  const aboutTime = text(/class="startTime">([\s\S]*?)<\/p>/.exec(aside)?.[1]);
  const [, blockStart, blockEnd] = /(\d{1,2}:\d{2})(?:\s*-\s*(\d{1,2}:\d{2}))?/.exec(aboutTime || blockText) || [];
  const hhmm = (t) => t && t.padStart(5, '0');

  // Repeating events list every performance under "All dates".
  const plain = text(aside);
  const list = plain.slice(plain.indexOf('All dates')).split(/Tickets:|Contacts/)[0];
  if (plain.includes('All dates')) {
    const found = [...list.matchAll(/(\d{1,2}) ([A-Z][a-z]{2}) (\d{4})(?:\s+(\d{1,2}:\d{2}))?/g)].map(([, d, mon, y, time]) =>
      occurrence(`${y}-${pad(MONTHS.indexOf(mon.toLowerCase()) + 1)}-${pad(d)}`, hhmm(time), hhmm(blockEnd)),
    );
    if (found.length) return found;
  }

  const days = [...blockText.matchAll(/(\d{2})\.(\d{2})\.(\d{4})/g)].map(([, d, m, y]) => `${y}-${m}-${d}`);
  if (!days.length) return [];
  return [occurrence(days[0], hhmm(blockStart), hhmm(blockEnd), days[1] || days[0])];
}

function parsePrice(aside) {
  const block = text(/class="info-price">([\s\S]*?)<\/div>/.exec(aside)?.[1]);
  if (/free entrance|free of charge/i.test(block)) return { price: 0, priceMax: 0 };
  const amounts = [...block.matchAll(/EUR\s*([\d]+(?:[.,]\d+)?)/g)].map((m) => Number(m[1].replace(',', '.')));
  if (!amounts.length) return { price: null, priceMax: null };
  return { price: Math.min(...amounts), priceMax: Math.max(...amounts) };
}

const httpLink = (href) => {
  const url = decode(href || '').trim();
  return /^https?:\/\/[^\s"<>]+$/.test(url) && url.length <= 500 ? url : '';
};

/** Absolute hotlink to the event photo; strips resize query strings. Empty when none found. */
function parseImage(html) {
  const og =
    /property=["']og:image["'][^>]*content=["']([^"']+)["']/i.exec(html)?.[1] ||
    /content=["']([^"']+)["'][^>]*property=["']og:image["']/i.exec(html)?.[1];
  const raw =
    og ||
    [...html.matchAll(/(?:src|data-src)=["'](\/userfiles\/images\/[^"']+)["']/gi)].map((m) => m[1])[0] ||
    '';
  if (!raw) return '';
  const absolute = raw.startsWith('http') ? raw : SITE + raw;
  try {
    const url = new URL(decode(absolute).trim());
    url.search = '';
    url.hash = '';
    return url.href.length <= 500 ? url.href : '';
  } catch {
    return '';
  }
}

/** Returns the event's facts, or null when the page has no title or dates. */
export function parseEvent(html, path) {
  const start = html.indexOf('<h1');
  if (start < 0) return null;
  const body = html.slice(start);
  const aside = /<aside class="event-aside">([\s\S]*?)<\/aside>/.exec(body)?.[1] || '';
  const title = text(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(body)?.[1]).slice(0, 200);
  const occurrences = parseDates(body, aside).sort((a, b) => a.startsAt - b.startsAt);
  if (!title || !occurrences.length) return null;

  const field = (label) => text(new RegExp(`<dt>${label}:</dt>\\s*<dd>([\\s\\S]*?)</dd>`).exec(aside)?.[1]);
  const coords = /maps\/search\/\?api=1&(?:amp;)?query=(-?[\d.]+),(-?[\d.]+)/.exec(aside);
  const lat = Number(coords?.[1]);
  const lng = Number(coords?.[2]);
  const slug = path.split('/').at(-2);

  return {
    externalId: `liveriga:${path}`,
    title,
    category: CATEGORY[slug] || 'culture',
    venue: (field('Place') || field('Address') || 'Riga').slice(0, 200),
    address: field('Address').slice(0, 200),
    // Ignore coordinates outside Latvia (typos on the source page).
    location: lat > 55.6 && lat < 58.1 && lng > 20.9 && lng < 28.3 ? { lat, lng } : null,
    occurrences,
    ...parsePrice(aside),
    imageUrl: parseImage(html),
    ticketUrl: httpLink(/<a href="([^"]+)"[^>]*class="[^"]*buy-btn/.exec(aside)?.[1]),
    website: httpLink(/<dt>web:<\/dt>\s*<dd><a href="([^"]+)"/.exec(aside)?.[1]),
  };
}
