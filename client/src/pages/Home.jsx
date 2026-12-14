import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { EventCard } from '../components/Events.jsx';
import { presetRange } from '../dates.js';
import { CATEGORIES } from '../i18n.js';
import { useApp, useFetch } from '../state.jsx';

function Skyline() {
  // Stylised Vanšu Bridge over the Daugava.
  return (
    <svg className="skyline" viewBox="0 0 800 400" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0d1026" />
          <stop offset=".65" stopColor="#35234a" />
          <stop offset="1" stopColor="#a5513f" />
        </linearGradient>
      </defs>
      <rect width="800" height="290" fill="url(#sky)" />
      <rect y="290" width="800" height="110" fill="#0c0d18" />
      <path fill="#12111f" d="M0 290v-30h30v-18h22v26h40v-40l10-30 10 30v40h35v-22h30v30h45v-16h28v-52l6-34 6 34v52h50v16h40v-26h34v26h60v-20h26v34Z" />
      <g stroke="#ffd9a8" fill="none">
        <path strokeWidth="7" d="M560 290 585 45" />
        <path strokeWidth="3" d="M200 292H800" />
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <path key={i} strokeWidth=".9" opacity=".75" d={`M${584 - i} ${55 + i * 14} L${250 + i * 45} 292 M${584 - i} ${55 + i * 14} L${790 - i * 28} 292`} />
        ))}
      </g>
      {Array.from({ length: 70 }, (_, i) => (
        <rect key={i} x={(i * 97) % 800} y={300 + ((i * 37) % 80)} width={4 + (i % 5) * 4} height="1.6" fill={i % 3 ? '#ffb36b' : '#ff8060'} opacity={0.15 + (i % 4) * 0.12} />
      ))}
    </svg>
  );
}

function Section({ title, to, events, note }) {
  const { t } = useApp();
  if (!events?.length) return null;
  return (
    <section>
      <div className="section-head">
        <h2>{title}</h2>
        {to && <Link to={to}>{t('viewAll')} →</Link>}
      </div>
      <div className="grid">
        {events.map((e, i) => (
          <EventCard key={e.id} event={e} note={note?.(i)} priority={i < 4} />
        ))}
      </div>
    </section>
  );
}

export default function Home() {
  const { t, user } = useApp();
  const navigate = useNavigate();
  const [filters, setFilters] = useState({ q: '', date: '', category: '', price: '' });
  const set = (key) => (e) => setFilters({ ...filters, [key]: e.target.value });

  const weekend = new URLSearchParams({ ...presetRange('weekend'), sort: 'date', ongoing: 0, limit: 8 });
  const featured = useFetch('/events?featured=1&sort=date&limit=4');
  const popular = useFetch(`/events?${weekend}`);
  const today = useFetch(`/events?${new URLSearchParams({ ...presetRange('today'), sort: 'date', ongoing: 0, limit: 8 })}`);
  const soon = useFetch('/events?sort=date&ongoing=0&limit=12');
  const ongoing = useFetch('/events?sort=date&ongoing=1&limit=8');
  // The path includes the profile, so recommendations refresh when saves or interests change.
  const recs = useFetch(user ? `/me/recommendations?v=${user.saved.length}-${user.attended.length}-${user.interests.join('.')}` : null);

  const search = (e) => {
    e.preventDefault();
    navigate(`/events?${new URLSearchParams(Object.entries(filters).filter(([, v]) => v))}`);
  };

  return (
    <>
      <div className="hero">
        <Skyline />
        <div className="hero-content">
          <h1>
            {t('heroTop')}
            <br />
            <em>{t('heroCity')}</em> {t('heroEnd')}
          </h1>
          <p>{t('heroSub')}</p>
          <form onSubmit={search} role="search">
            <div className="search">
              <input value={filters.q} onChange={set('q')} placeholder={t('search')} aria-label={t('search')} />
              <button className="btn">{t('searchButton')}</button>
            </div>
            <div className="chips">
              <select value={filters.date} onChange={set('date')} aria-label={t('dates')}>
                <option value="">{t('anyDate')}</option>
                <option value="today">{t('today')}</option>
                <option value="weekend">{t('thisWeekend')}</option>
                <option value="week">{t('next7')}</option>
                <option value="month">{t('next30')}</option>
              </select>
              <select value={filters.category} onChange={set('category')} aria-label={t('categories')}>
                <option value="">{t('allCategories')}</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {t(c)}
                  </option>
                ))}
              </select>
              <select value={filters.price} onChange={set('price')} aria-label={t('anyPrice')}>
                <option value="">{t('anyPrice')}</option>
                <option value="free">{t('free')}</option>
                {[10, 25, 50].map((p) => (
                  <option key={p} value={p}>
                    {t('upTo')} €{p}
                  </option>
                ))}
              </select>
            </div>
          </form>
        </div>
      </div>

      <div className="page">
        {soon.error && <p className="error">{soon.error}</p>}
        {user && (
          <Section
            title={t('forYou')}
            events={recs.data?.recommendations.map((r) => r.event)}
            note={(i) => t(`because_${recs.data.recommendations[i].reason}`)}
          />
        )}
        <Section title={t('featured')} events={featured.data?.events} />
        <Section title={t('todayHeading')} to="/events?date=today" events={today.data?.events} />
        <Section title={t('weekend')} to="/events?date=weekend" events={popular.data?.events} />
        <Section title={t('comingUp')} to="/events?sort=date" events={soon.data?.events} />
        <Section title={t('ongoing')} events={ongoing.data?.events} />
      </div>
    </>
  );
}
