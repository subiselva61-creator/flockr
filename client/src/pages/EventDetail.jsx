import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { EventArt, Heart, Price, Verified } from '../components/Events.jsx';
import MapView from '../components/MapView.jsx';
import { addToCalendar, dayMonth, time, when } from '../dates.js';
import { useApp, useFetch } from '../state.jsx';

function Tickets({ event, onBooked }) {
  const { t, user } = useApp();
  const [quantity, setQuantity] = useState(1);
  const [booking, setBooking] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (new Date(event.endsAt) < new Date()) return <p className="muted">{t('ended')}</p>;
  if (!user) return null;

  const book = async () => {
    setBusy(true);
    setError('');
    try {
      const d = await api(`/events/${event.id}/book`, { method: 'POST', body: { quantity } });
      setBooking(d.booking);
      onBooked();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="tickets">
      {event.ticketsLeft === 0 ? (
        <strong>{t('soldOut')}</strong>
      ) : (
        <>
          <select value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} aria-label={t('quantity')}>
            {Array.from({ length: Math.min(10, event.ticketsLeft ?? 10) }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </select>
          <button type="button" className="btn" onClick={book} disabled={busy}>
            {event.price ? t('getTickets') : t('register_free')}
          </button>
        </>
      )}
      {event.ticketsLeft > 0 && (
        <p className="muted">
          {event.ticketsLeft} {t('ticketsLeft')}
        </p>
      )}
      {booking && (
        <p className="success" role="status">
          {t('reserved')} <strong>{booking.code}</strong> · <Link to="/saved?tab=tickets">{t('myTickets')}</Link>
        </p>
      )}
      {error && <p className="error">{error}</p>}
      {event.price > 0 && <p className="muted small">{t('demoPayment')}</p>}
    </div>
  );
}

export default function EventDetail() {
  const { id } = useParams();
  const { t, lang, locale, user, toggle } = useApp();
  const { data, error, reload } = useFetch(`/events/${id}`);
  const [shared, setShared] = useState(false);
  const event = data?.event.id === id ? data.event : null;
  const markers = useMemo(() => (event?.location ? [{ key: event.id, ...event.location, title: event.venue }] : []), [event]);

  if (error) return <p className="page error">{error}</p>;
  if (!event) return <p className="page muted">{t('loading')}</p>;

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: event.title, url });
      else {
        await navigator.clipboard.writeText(url);
        setShared(true);
      }
    } catch {
      /* the user closed the share sheet */
    }
  };

  const description = event.description[lang] || event.description.en;
  const ended = new Date(event.endsAt) < new Date();
  const started = new Date(event.startsAt) < new Date();

  return (
    <div className="page">
      <Link to="/events" className="muted">
        ← {t('back')}
      </Link>
      <div className="detail">
        <EventArt event={event} className="detail-art" width={960} ratio="4:3" priority />
        <div>
          <p className="date-chip">
            {when(event, locale, t)}
          </p>
          <h1>{event.title}</h1>
          <p>
            {[event.venue, event.neighbourhood].filter(Boolean).join(', ')}
            {event.location && (
              <>
                {' · '}
                <Link to={`/map?event=${event.id}`}>{t('onMap')}</Link>
              </>
            )}
          </p>
          <p>
            <span className="tag">{t(event.category)}</span>
            {event.tags.map((tag) => (
              <span className="tag" key={tag}>
                {tag}
              </span>
            ))}
          </p>
          <p className="big-price">
            <Price value={event.price} max={event.priceMax} />
          </p>
          {event.source ? (
            <div className="tickets">
              {event.ticketUrl && !ended && (
                <a className="btn" href={event.ticketUrl} target="_blank" rel="noopener noreferrer">
                  {t('buyTickets')} ↗
                </a>
              )}
              <a className="btn ghost" href={event.source.url} target="_blank" rel="noopener noreferrer">
                {t('moreInfo')} {event.source.name} ↗
              </a>
            </div>
          ) : (
            <Tickets key={event.id} event={event} onBooked={reload} />
          )}
          <div className="actions">
            <Heart id={event.id} />
            {!ended && (
              <button type="button" className="btn ghost" onClick={() => addToCalendar(event)}>
                {t('addToCalendar')}
              </button>
            )}
            <button type="button" className="btn ghost" onClick={share}>
              {shared ? t('copied') : t('share')}
            </button>
            {user && started && (
              <button type="button" className="btn ghost" aria-pressed={Boolean(user.attended.includes(event.id))} onClick={() => toggle('attended', event.id)}>
                {user.attended.includes(event.id) ? '✓ ' : ''}
                {t('iWent')}
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="detail">
        <div>
          {description && (
            <>
              <h2>{t('aboutEvent')}</h2>
              <p className="description" lang={event.description[lang] ? lang : 'en'}>
                {description}
              </p>
            </>
          )}
          {event.dates.length > 1 && (
            <>
              <h2>{t('allDates')}</h2>
              <ul className="dates">
                {event.dates.map((d) => (
                  <li key={d.startsAt}>
                    {dayMonth(d.startsAt, locale)}
                    {d.hasTime && ` · ${time(d.startsAt, locale)}`}
                  </li>
                ))}
              </ul>
            </>
          )}
          <dl>
            {event.organizer && (
              <>
                <dt>{t('organizer')}</dt>
                <dd>
                  {event.organizer.name} {event.organizer.verified && <Verified />}
                </dd>
              </>
            )}
            {event.website && (
              <>
                <dt>{t('website')}</dt>
                <dd>
                  <a href={event.website} target="_blank" rel="noopener noreferrer">
                    {new URL(event.website).hostname}
                  </a>
                </dd>
              </>
            )}
            {event.source && (
              <>
                <dt>{t('source')}</dt>
                <dd>
                  <a href={event.source.url} target="_blank" rel="noopener noreferrer">
                    {event.source.name}
                  </a>
                </dd>
              </>
            )}
          </dl>
        </div>
        <div>
          <h2>{t('location')}</h2>
          <p>{[event.venue, event.address].filter(Boolean).join(', ')}</p>
          {event.location && <MapView key={event.id} markers={markers} center={[event.location.lat, event.location.lng]} zoom={14} className="small-map" />}
          <p>
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(event.location ? `${event.location.lat},${event.location.lng}` : `${event.address || event.venue}, Riga`)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t('directions')} ↗
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
