import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import MapView from '../components/MapView.jsx';
import { dayMonth, time, toRigaInput } from '../dates.js';
import { CATEGORIES } from '../i18n.js';
import { useApp, useFetch } from '../state.jsx';

const blank = {
  title: '',
  category: 'music',
  venue: '',
  neighbourhood: '',
  location: { lat: 56.9496, lng: 24.1052 },
  startsAt: '',
  endsAt: '',
  price: 0,
  capacity: '',
  tags: '',
  imageUrl: '',
  website: '',
  description: { en: '', lv: '', ru: '' },
};

const toForm = (e) => ({
  ...e,
  startsAt: toRigaInput(e.startsAt),
  endsAt: toRigaInput(e.endsAt),
  capacity: e.capacity ?? '',
  tags: e.tags.join(', '),
});

function EventForm({ initial, onDone, onCancel }) {
  const { t } = useApp();
  const [form, setForm] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const markers = useMemo(() => [{ key: 'venue', ...form.location, title: 'Venue' }], [form.location]);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api(initial.id ? `/organizer/events/${initial.id}` : '/organizer/events', { method: initial.id ? 'PUT' : 'POST', body: form });
      onDone();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const field = (key, label, props = {}) => (
    <label>
      {label}
      <input value={form[key]} onChange={set(key)} {...props} />
    </label>
  );

  return (
    <form onSubmit={submit} className="form panel">
      <h2>{initial.id ? 'Edit event' : 'New event'}</h2>
      {field('title', 'Title', { required: true, maxLength: 140 })}
      <div className="form-row">
        <label>
          Category
          <select value={form.category} onChange={set('category')}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t(c)}
              </option>
            ))}
          </select>
        </label>
        {field('tags', 'Tags (comma separated)')}
      </div>
      <div className="form-row">
        {field('startsAt', 'Starts (Riga time)', { type: 'datetime-local', required: true })}
        {field('endsAt', 'Ends (Riga time)', { type: 'datetime-local', required: true })}
      </div>
      <div className="form-row">
        {field('price', 'Price (€, 0 = free)', { type: 'number', min: 0, max: 10000, step: '0.01', required: true })}
        {field('capacity', 'Capacity (blank = unlimited)', { type: 'number', min: 0, step: 1 })}
      </div>
      <div className="form-row">
        {field('venue', 'Venue', { required: true, maxLength: 140 })}
        {field('neighbourhood', 'Neighbourhood', { required: true, maxLength: 60 })}
      </div>
      <p className="muted small">Click the map to place the venue.</p>
      <MapView
        markers={markers}
        center={[form.location.lat, form.location.lng]}
        className="small-map"
        onPick={(p) => setForm((f) => ({ ...f, location: { lat: +p.lat.toFixed(5), lng: +p.lng.toFixed(5) } }))}
      />
      <p className="muted small">
        {form.location.lat}, {form.location.lng}
      </p>
      {[
        ['en', 'Description (English)'],
        ['lv', 'Description (Latvian, optional)'],
        ['ru', 'Description (Russian, optional)'],
      ].map(([code, label]) => (
        <label key={code}>
          {label}
          <textarea
            rows={3}
            maxLength={4000}
            required={code === 'en'}
            value={form.description[code]}
            onChange={(e) => setForm({ ...form, description: { ...form.description, [code]: e.target.value } })}
          />
        </label>
      ))}
      {field('imageUrl', 'Image URL (optional)', { type: 'url' })}
      {field('website', 'Event website (optional)', { type: 'url' })}
      {error && <p className="error">{error}</p>}
      <div className="actions">
        <button className="btn" disabled={busy}>
          Save event
        </button>
        <button type="button" className="btn ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function Dashboard() {
  const { user, setUser, locale } = useApp();
  const { data, error, reload } = useFetch('/organizer/events');
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState('');
  const org = user.organizer || {};

  const run = async (action) => {
    setMessage('');
    try {
      await action();
      reload();
    } catch (e) {
      setMessage(e.message);
    }
  };

  const requestVerification = () =>
    run(async () => {
      const d = await api('/organizer/verification-request', { method: 'POST' });
      setUser(d.user);
    });

  return (
    <div className="page narrow">
      <h1>{org.name || 'Your events'}</h1>
      {user.role === 'organizer' && (
        <p>
          {org.verified ? (
            <span className="success">✓ Verified organizer</span>
          ) : org.verificationRequested ? (
            <span className="muted">Verification requested. An admin will review it.</span>
          ) : (
            <button type="button" className="btn ghost" onClick={requestVerification}>
              Request verified badge
            </button>
          )}
        </p>
      )}
      {editing ? (
        <EventForm
          key={editing.id || 'new'}
          initial={editing}
          onCancel={() => setEditing(null)}
          onDone={() => {
            setEditing(null);
            reload();
          }}
        />
      ) : (
        <button type="button" className="btn" onClick={() => setEditing(blank)}>
          + New event
        </button>
      )}
      {(error || message) && <p className="error">{error || message}</p>}
      {data?.events.length === 0 && <p className="empty">You have not published any events yet.</p>}
      {data?.events.map((e) => (
        <article className="panel manage" key={e.id}>
          <div>
            <h3>
              <Link to={`/events/${e.id}`}>{e.title}</Link>
            </h3>
            <p className="muted">
              {dayMonth(e.startsAt, locale)} {time(e.startsAt, locale)} · {e.venue}
            </p>
            <p>
              Tickets reserved: {e.sales.tickets} · €{e.sales.revenue.toFixed(2)} revenue · €{e.sales.commission.toFixed(2)} Flockr commission
            </p>
          </div>
          <div className="actions">
            {e.featured ? (
              <span className="tag accent">Featured</span>
            ) : e.featureRequested ? (
              <span className="tag">Feature requested</span>
            ) : (
              new Date(e.endsAt) > new Date() && (
                <button type="button" className="btn ghost" onClick={() => run(() => api(`/organizer/events/${e.id}/feature-request`, { method: 'POST' }))}>
                  Request feature
                </button>
              )
            )}
            <button type="button" className="btn ghost" onClick={() => setEditing(toForm(e))}>
              Edit
            </button>
            <button type="button" className="btn ghost" onClick={() => window.confirm(`Delete "${e.title}"?`) && run(() => api(`/organizer/events/${e.id}`, { method: 'DELETE' }))}>
              Delete
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}

export default function Organizers() {
  const { user, ready } = useApp();
  if (!ready) return null;
  if (user && user.role !== 'user') return <Dashboard />;
  return (
    <div className="page narrow">
      <h1>For organizers</h1>
      <p>Put your events in front of students, young adults and visitors looking for something to do in Riga.</p>
      <div className="grid">
        {[
          ['Publish events', 'List your events with descriptions in English, Latvian and Russian, and pin the venue on the map.'],
          ['Verified badge', 'Trusted organizers get a badge so people know the information is reliable.'],
          ['Featured placement', 'Ask for higher visibility on the home page and in search results.'],
          ['Ticket reservations', 'Track reservations and revenue for each event.'],
        ].map(([title, text]) => (
          <div className="panel" key={title}>
            <h3>{title}</h3>
            <p className="muted">{text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
