import { useState } from 'react';
import { Link } from 'react-router-dom';
import { fmt, time, when } from '../dates.js';
import { useApp } from '../state.jsx';

const HUES = { music: 268, theatre: 348, festival: 320, nightlife: 245, culture: 28, art: 190, food: 12, sport: 140, tech: 210, wellness: 165, market: 40 };

/** LiveRiga serves huge originals; ask for a cropped WebP thumbnail instead (~20–40KB). */
export function sizedImage(url, width = 480, ratio = '3:2') {
  if (!url) return '';
  try {
    const u = new URL(url);
    if (!u.hostname.includes('liveriga.com')) return url;
    u.search = '';
    u.searchParams.set('w', String(width));
    u.searchParams.set('mode', `${ratio}|crop`);
    return u.href;
  } catch {
    return url;
  }
}

function PlaceholderArt({ event, className = '' }) {
  const seed = [...(event.id || 'x')].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7);
  const hue = HUES[event.category] ?? 260;
  return (
    <svg className={`art placeholder ${className}`} viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="160" height="100" fill={`hsl(${hue} 45% 11%)`} />
      {[0, 1, 2, 3, 4].map((i) => {
        const x = 12 + i * 34 + ((seed * (i + 3)) % 17);
        const tip = (seed * (i + 5)) % 160;
        return <polygon key={i} points={`${x},-5 ${tip - 14},100 ${tip + 14},100`} fill={`hsl(${hue + i * 9} 85% 62%)`} opacity="0.2" />;
      })}
      <circle cx={30 + (seed % 100)} cy="24" r="22" fill={`hsl(${hue + 20} 90% 70%)`} opacity="0.28" />
      <path
        fill="#07070a"
        d={`M0 100V86${Array.from({ length: 16 }, (_, i) => `q5 ${-7 - ((seed * (i + 2)) % 11)} 10 0`).join('')}V100Z`}
      />
    </svg>
  );
}

/** Instant category art, then fade in a small LiveRiga photo when ready. */
export function EventArt({ event, className = '', width = 480, ratio = '3:2', priority = false }) {
  const src = sizedImage(event.imageUrl, width, ratio);
  const [ready, setReady] = useState(false);
  if (!src) return <PlaceholderArt event={event} className={className} />;
  return (
    <span className={`art-frame ${className}`}>
      <PlaceholderArt event={event} />
      <img
        className={`art photo ${ready ? 'ready' : ''}`}
        src={src}
        alt=""
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={priority ? 'high' : 'low'}
        onLoad={() => setReady(true)}
      />
    </span>
  );
}

export function Verified() {
  const { t } = useApp();
  return (
    <span className="verified" title={t('verified')} aria-label={t('verified')} role="img">
      ✓
    </span>
  );
}

export function Heart({ id }) {
  const { user, toggle, t } = useApp();
  if (!user) return null;
  const on = Boolean(user.saved.includes(id));
  return (
    <button
      type="button"
      className={`heart ${on ? 'on' : ''}`}
      aria-pressed={on}
      aria-label={on ? t('unsave') : t('save')}
      title={on ? t('unsave') : t('save')}
      onClick={() => toggle('saved', id)}
    >
      {on ? '♥' : '♡'}
    </button>
  );
}

export function Price({ value, max }) {
  const { t, locale } = useApp();
  if (value == null) return t('priceUnknown');
  const euro = (n) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }).format(n);
  if (value === 0 && !(max > 0)) return t('free');
  return max > value ? `${euro(value)} – ${euro(max)}` : euro(value);
}

export function EventCard({ event, note, priority = false }) {
  const { locale, t } = useApp();
  return (
    <article className="card">
      <Link to={`/events/${event.id}`} className="card-link">
        <EventArt event={event} width={480} ratio="3:2" priority={priority} />
        <div className="card-body">
          <span className="date-chip">
            {when(event, locale, t)}
          </span>
          <h3>{event.title}</h3>
          <p>
            {event.venue} {event.organizer?.verified && <Verified />}
          </p>
          <p className="card-price">
            <Price value={event.price} max={event.priceMax} />
          </p>
          {note && <p className="note">{note}</p>}
        </div>
      </Link>
      <Heart id={event.id} />
    </article>
  );
}

export function EventRow({ event, children }) {
  const { locale, t } = useApp();
  const running = event.multiDay && new Date(event.startsAt) < new Date();
  const day = running ? event.endsAt : event.startsAt;
  return (
    <article className="row">
      <div className="row-date">
        {running && <span>{t('until')}</span>}
        <strong>{fmt(day, locale, { day: 'numeric' })}</strong>
        {!running && <span>{fmt(day, locale, { weekday: 'short' })}</span>}
        <span>{fmt(day, locale, { month: 'short' })}</span>
      </div>
      <Link to={`/events/${event.id}`} className="row-art" tabIndex={-1} aria-hidden="true">
        <EventArt event={event} width={240} ratio="4:3" />
      </Link>
      <div className="row-body">
        <h3>
          <Link to={`/events/${event.id}`}>{event.title}</Link>
        </h3>
        <p>
          {event.hasTime && !event.multiDay && `${time(event.startsAt, locale)} · `}
          {event.venue} {event.organizer?.verified && <Verified />}
        </p>
        <p>
          <span className="tag">{t(event.category)}</span>
          <span className="tag">
            <Price value={event.price} max={event.priceMax} />
          </span>
          {event.featured && <span className="tag accent">{t('featured')}</span>}
        </p>
        {children}
      </div>
      <Heart id={event.id} />
    </article>
  );
}
