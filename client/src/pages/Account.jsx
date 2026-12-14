import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { EventRow } from '../components/Events.jsx';
import { CATEGORIES } from '../i18n.js';
import { useApp, useFetch } from '../state.jsx';

function Interests() {
  const { user, setUser, t } = useApp();
  const toggle = async (category) => {
    const interests = user.interests.includes(category) ? user.interests.filter((c) => c !== category) : [...user.interests, category];
    const d = await api('/me/interests', { method: 'PUT', body: { interests } });
    setUser(d.user);
  };
  return (
    <>
      <p className="muted">{t('interestsHelp')}</p>
      <div className="chips">
        {CATEGORIES.map((c) => (
          <button key={c} type="button" className={`chip ${user.interests.includes(c) ? 'on' : ''}`} aria-pressed={user.interests.includes(c)} onClick={() => toggle(c)}>
            {t(c)}
          </button>
        ))}
      </div>
    </>
  );
}

export function Saved() {
  const { user, ready, t } = useApp();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'upcoming';
  const { data, error } = useFetch(user ? `/me/library?v=${user.saved.length}-${user.attended.length}` : null);

  if (!ready) return null;
  if (!user) {
    return (
      <div className="page narrow">
        <h1>{t('savedEvents')}</h1>
        <p className="empty">{t('nothingHere')}</p>
        <Link to="/events">{t('allEvents')} →</Link>
      </div>
    );
  }

  const isPast = (e) => new Date(e.endsAt) < new Date();
  const lists = {
    upcoming: data?.saved.filter((e) => !isPast(e)),
    past: data?.saved.filter(isPast),
    attended: data?.attended,
  };
  const tabs = [
    ['upcoming', t('upcoming')],
    ['past', t('past')],
    ['attended', t('attended')],
    ['tickets', t('myTickets')],
    ['interests', t('interests')],
  ];
  const empty = <p className="empty">{t('nothingHere')}</p>;

  return (
    <div className="page narrow">
      <h1>{t('savedEvents')}</h1>
      <p className="muted">
        {user.name} · {user.email}
      </p>
      <div className="tabs" role="tablist">
        {tabs.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setParams({ tab: key }, { replace: true })}>
            {label}
          </button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
      {tab === 'interests' && <Interests />}
      {tab === 'tickets' &&
        (data?.bookings.length === 0
          ? empty
          : data?.bookings.map((b) => (
              <EventRow key={b.id} event={b.event}>
                <p className="ticket">
                  {b.quantity} × <strong>{b.code}</strong> · €{b.total}
                </p>
              </EventRow>
            )))}
      {lists[tab] && (lists[tab].length === 0 ? empty : lists[tab].map((e) => <EventRow key={e.id} event={e} />))}
      {data?.saved.length === 0 && tab === 'upcoming' && <Link to="/events">{t('allEvents')} →</Link>}
    </div>
  );
}
