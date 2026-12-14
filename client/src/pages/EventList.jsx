import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { EventRow } from '../components/Events.jsx';
import { dayMonth, presetRange, time } from '../dates.js';
import { CATEGORIES } from '../i18n.js';
import { useApp, useFetch } from '../state.jsx';

/** Converts the address-bar filters into an API query. */
export function apiQuery(params) {
  const query = new URLSearchParams();
  for (const key of ['q', 'category', 'neighbourhood', 'verified', 'sort']) {
    if (params.get(key)) query.set(key, params.get(key));
  }
  const date = params.get('date');
  if (date === 'past') query.set('when', 'past');
  else if (date === 'custom') {
    for (const key of ['from', 'to']) if (params.get(key)) query.set(key, params.get(key));
  } else {
    for (const [key, value] of Object.entries(presetRange(date))) query.set(key, value);
  }
  const price = params.get('price');
  if (price === 'free') query.set('free', '1');
  else if (price) query.set('maxPrice', price);
  return query.toString();
}

export function Filters() {
  const { t } = useApp();
  const [params, setParams] = useSearchParams();
  const meta = useFetch('/meta');
  const [q, setQ] = useState(params.get('q') || '');

  const set = (key, value) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );

  // Keep the box in step with the address bar, and search shortly after typing stops.
  useEffect(() => setQ(params.get('q') || ''), [params.get('q')]);
  useEffect(() => {
    if (q.trim() === (params.get('q') || '')) return;
    const timer = setTimeout(() => set('q', q.trim()), 300);
    return () => clearTimeout(timer);
  }, [q]);

  const select = (key, label, options) => (
    <select value={params.get(key) || ''} onChange={(e) => set(key, e.target.value)} aria-label={label}>
      {options.map(([value, text]) => (
        <option key={value} value={value}>
          {text}
        </option>
      ))}
    </select>
  );

  return (
    <div className="filters">
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search')} aria-label={t('search')} />
      <div className="chips">
        {select('date', t('dates'), [
          ['', t('anyDate')],
          ['today', t('today')],
          ['weekend', t('thisWeekend')],
          ['week', t('next7')],
          ['month', t('next30')],
          ['custom', t('customDates')],
          ['past', t('past')],
        ])}
        {params.get('date') === 'custom' && (
          <>
            <input type="date" aria-label="from" value={params.get('from') || ''} onChange={(e) => set('from', e.target.value)} />
            <input type="date" aria-label="to" value={params.get('to') || ''} onChange={(e) => set('to', e.target.value)} />
          </>
        )}
        {select('category', t('categories'), [['', t('allCategories')], ...CATEGORIES.map((c) => [c, t(c)])])}
        {select('neighbourhood', t('location'), [['', t('allAreas')], ...(meta.data?.neighbourhoods || []).map((n) => [n, n])])}
        {select('price', t('anyPrice'), [['', t('anyPrice')], ['free', t('free')], ...[10, 25, 50].map((p) => [String(p), `${t('upTo')} €${p}`])])}
        <label className="check">
          <input type="checkbox" checked={params.get('verified') === '1'} onChange={(e) => set('verified', e.target.checked ? '1' : '')} />
          {t('verifiedOnly')}
        </label>
        {[...params.keys()].length > 0 && (
          <button type="button" className="link" onClick={() => setParams({}, { replace: true })}>
            {t('clear')}
          </button>
        )}
      </div>
    </div>
  );
}

export default function EventList() {
  const { t, locale } = useApp();
  const meta = useFetch('/meta');
  const [params, setParams] = useSearchParams();
  const { data, error, loading } = useFetch(`/events?${apiQuery(params)}&limit=500`);

  return (
    <div className="page narrow">
      <h1>{t('allEvents')}</h1>
      <Filters />
      <div className="section-head">
        <span className="muted" role="status">
          {loading ? t('loading') : `${data?.total ?? 0} ${t('found')}`}
        </span>
        <select
          value={params.get('sort') || 'featured'}
          aria-label="sort"
          onChange={(e) => {
            const next = new URLSearchParams(params);
            next.set('sort', e.target.value);
            setParams(next, { replace: true });
          }}
        >
          <option value="featured">{t('sortFeatured')}</option>
          <option value="date">{t('sortDate')}</option>
          <option value="price">{t('sortPrice')}</option>
        </select>
      </div>
      {meta.data?.updatedAt && (
        <p className="muted small">
          {t('updated')} {dayMonth(meta.data.updatedAt, locale)} {time(meta.data.updatedAt, locale)} · {t('source')}:{' '}
          <a href="https://www.liveriga.com/en/3-events" target="_blank" rel="noopener noreferrer">
            LiveRiga
          </a>
        </p>
      )}
      {error && <p className="error">{error}</p>}
      {data?.events.length === 0 && !loading && <p className="empty">{t('noEvents')}</p>}
      {data?.events.map((e) => (
        <EventRow key={e.id} event={e} />
      ))}
    </div>
  );
}
