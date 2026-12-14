import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { EventRow } from '../components/Events.jsx';
import MapView from '../components/MapView.jsx';
import { useApp, useFetch } from '../state.jsx';
import { apiQuery, Filters } from './EventList.jsx';

export default function MapPage() {
  const { t } = useApp();
  const [params] = useSearchParams();
  const focus = params.get('event');
  const { data, error } = useFetch(`/events?${apiQuery(params)}&limit=500`);
  const [selected, setSelected] = useState(null);

  // One pin per venue, labelled with the number of events there.
  const venues = useMemo(() => {
    const byPlace = new Map();
    for (const e of data?.events || []) {
      if (!e.location) continue;
      const key = `${e.location.lat},${e.location.lng}`;
      if (!byPlace.has(key)) byPlace.set(key, { key, ...e.location, title: e.venue, events: [] });
      byPlace.get(key).events.push(e);
    }
    return [...byPlace.values()].map((v) => ({ ...v, count: v.events.length }));
  }, [data]);

  const current = venues.find((v) => (selected ? v.key === selected : v.events.some((e) => e.id === focus)));

  return (
    <div className="page">
      <h1>{t('map')}</h1>
      <Filters />
      {error && <p className="error">{error}</p>}
      <div className="map-layout">
        <MapView markers={venues} onSelect={setSelected} />
        <aside>
          <h2>{current ? current.title : `${data?.events.length ?? 0} ${t('found')}`}</h2>
          {(current?.events || data?.events || []).map((e) => (
            <EventRow key={e.id} event={e} />
          ))}
        </aside>
      </div>
    </div>
  );
}
