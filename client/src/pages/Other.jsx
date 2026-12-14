import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api } from '../api.js';
import { CATEGORIES } from '../i18n.js';
import { useApp, useFetch } from '../state.jsx';

export function Categories() {
  const { t } = useApp();
  const meta = useFetch('/meta');
  return (
    <div className="page narrow">
      <h1>{t('categories')}</h1>
      <div className="grid">
        {CATEGORIES.map((c) => (
          <Link key={c} to={`/events?category=${c}`} className="panel category">
            <h3>{t(c)}</h3>
            <span className="muted">
              {meta.data?.categories.find((x) => x.id === c)?.count ?? 0} {t('found')}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function Admin() {
  const { user, ready } = useApp();
  const { data, error, reload } = useFetch(user?.role === 'admin' ? '/admin/overview' : null);
  const [message, setMessage] = useState('');

  if (!ready) return null;
  if (user?.role !== 'admin') return <Navigate to="/" replace />;

  const put = async (path, body) => {
    setMessage('');
    try {
      await api(path, { method: 'PUT', body });
      reload();
    } catch (e) {
      setMessage(e.message);
    }
  };

  return (
    <div className="page narrow">
      <h1>Admin</h1>
      {(error || message) && <p className="error">{error || message}</p>}
      {data && (
        <p className="muted">
          {data.stats.users} accounts · {data.stats.tickets} tickets reserved · €{data.stats.commission.toFixed(2)} commission
        </p>
      )}
      <h2>Organizers</h2>
      {data?.organizers.map((o) => (
        <div className="panel manage" key={o.id}>
          <div>
            <h3>
              {o.name} {o.verified && <span className="verified">✓</span>}
            </h3>
            <p className="muted">
              {o.email}
              {o.verificationRequested && ' · asking for verification'}
            </p>
          </div>
          <div className="actions">
            <button type="button" className="btn ghost" onClick={() => put(`/admin/organizers/${o.id}/verified`, { verified: !o.verified })}>
              {o.verified ? 'Remove badge' : 'Verify'}
            </button>
            {o.verificationRequested && (
              <button type="button" className="btn ghost" onClick={() => put(`/admin/organizers/${o.id}/verified`, { verified: false })}>
                Decline
              </button>
            )}
          </div>
        </div>
      ))}
      <h2>Featured events and requests</h2>
      {data?.featured.length === 0 && <p className="empty">None.</p>}
      {data?.featured.map((e) => (
        <div className="panel manage" key={e.id}>
          <div>
            <h3>
              <Link to={`/events/${e.id}`}>{e.title}</Link>
            </h3>
            <p className="muted">
              {e.organizer.name}
              {e.featureRequested && ' · asking to be featured'}
            </p>
          </div>
          <div className="actions">
            <button type="button" className="btn ghost" onClick={() => put(`/admin/events/${e.id}/featured`, { featured: !e.featured })}>
              {e.featured ? 'Stop featuring' : 'Feature'}
            </button>
            {e.featureRequested && (
              <button type="button" className="btn ghost" onClick={() => put(`/admin/events/${e.id}/featured`, { featured: false })}>
                Decline
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export function About() {
  const team = [
    ['Rithwik Sonnakula', 'Team Lead'],
    ['Nithya Santosh', 'Product Designer'],
    ['Arca Gurpinar', 'Product Designer'],
    ['Gajendra Singh', 'Front-End Developer'],
    ['Mykhailo Zhurba', 'System Expert'],
    ['Garvit', 'Strategist'],
    ['Mehmet Kaan Ulu', 'Financial Advisor'],
  ];
  return (
    <div className="page narrow">
      <h1>Too many events. Too little awareness.</h1>
      <p>
        Event information in Riga is scattered across platforms, hard to filter and easy to miss. Flockr brings it into one place, with filtering by date,
        category, location and price, verified organizers, descriptions in three languages and recommendations that learn what you like.
      </p>
      <h2>The team</h2>
      <div className="grid">
        {team.map(([name, role]) => (
          <div className="panel" key={name}>
            <h3>{name}</h3>
            <p className="muted">{role}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
