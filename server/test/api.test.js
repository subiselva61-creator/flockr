import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';

process.env.JWT_SECRET = 'test-secret';
const { createApp } = await import('../src/app.js');
const { seed, DEMO_PASSWORD } = await import('../src/seed.js');
const { rigaToUtc } = await import('../src/util.js');

let mongo;
let api;
const tokens = {};

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri('test'));
  await seed();
  api = request(createApp());
  for (const who of ['user', 'organizer', 'community', 'admin']) {
    const res = await api.post('/api/auth/login').send({ email: `${who}@flockr.test`, password: DEMO_PASSWORD });
    tokens[who] = res.body.token;
  }
});

after(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

const as = (who) => ({ Authorization: `Bearer ${tokens[who]}` });
const list = async (query = '') => (await api.get(`/api/events${query}`).expect(200)).body.events;

const newEvent = (over = {}) => ({
  title: 'Test Gig',
  description: { en: 'A test.' },
  category: 'music',
  venue: 'Somewhere',
  neighbourhood: 'Centrs',
  location: { lat: 56.95, lng: 24.1 },
  startsAt: '2035-06-01T19:00',
  endsAt: '2035-06-01T22:00',
  price: 10,
  capacity: 3,
  ...over,
});

test('Riga wall-clock time converts to UTC in winter and summer', () => {
  assert.equal(rigaToUtc('2026-01-15T12:00').toISOString(), '2026-01-15T10:00:00.000Z');
  assert.equal(rigaToUtc('2026-07-15T12:00').toISOString(), '2026-07-15T09:00:00.000Z');
});

test('lists upcoming events only and supports filters', async () => {
  const all = await list();
  assert.ok(all.length >= 10);
  assert.ok(all.every((e) => new Date(e.endsAt) > new Date()));
  assert.ok((await list('?category=market')).every((e) => e.category === 'market'));
  assert.ok((await list('?free=1')).every((e) => e.price === 0));
  assert.ok((await list('?maxPrice=10')).every((e) => e.price <= 10));
  assert.ok((await list('?verified=1')).every((e) => e.organizer.verified));
  assert.deepEqual((await list('?q=jazz')).map((e) => e.title), ['Riga Winter Jazz Nights']);
  assert.equal((await list('?when=past')).length, 1);
  assert.equal((await list('?from=2035-01-01')).length, 0);
  await api.get('/api/events?q=(((&category[$ne]=x').expect(200);
});

test('register rejects weak input and never grants admin', async () => {
  await api.post('/api/auth/register').send({ name: 'A', email: 'bad', password: 'longenough' }).expect(400);
  await api.post('/api/auth/register').send({ name: 'A', email: 'a@b.test', password: 'short' }).expect(400);
  const res = await api.post('/api/auth/register').send({ name: 'A', email: 'a@b.test', password: 'longenough', role: 'admin' }).expect(201);
  assert.equal(res.body.user.role, 'user');
  await api.post('/api/auth/register').send({ name: 'A', email: 'A@B.test', password: 'longenough' }).expect(409);
  await api.post('/api/auth/login').send({ email: { $ne: null }, password: 'x' }).expect(401);
});

test('saving events and recommendations', async () => {
  const [first] = await list('?category=food');
  await api.put(`/api/me/saved/${first.id}`).expect(401);
  const saved = await api.put(`/api/me/saved/${first.id}`).set(as('user')).expect(200);
  assert.deepEqual(saved.body.user.saved, [first.id]);
  const rec = await api.get('/api/me/recommendations').set(as('user')).expect(200);
  assert.ok(rec.body.recommendations.length > 0);
  assert.ok(rec.body.recommendations.every((r) => r.event.id !== first.id));
  await api.put(`/api/me/attended/${first.id}`).set(as('user')).expect(400);
});

test('organizer manages only their own events', async () => {
  await api.post('/api/organizer/events').set(as('user')).send(newEvent()).expect(403);
  await api.post('/api/organizer/events').set(as('organizer')).send(newEvent({ endsAt: '2035-06-01T18:00' })).expect(400);
  await api.post('/api/organizer/events').set(as('organizer')).send(newEvent({ website: 'javascript:alert(1)' })).expect(400);
  const { body } = await api.post('/api/organizer/events').set(as('organizer')).send(newEvent({ featured: true })).expect(201);
  assert.equal(body.event.featured, false);
  await api.put(`/api/organizer/events/${body.event.id}`).set(as('community')).send(newEvent()).expect(403);
  await api.delete(`/api/organizer/events/${body.event.id}`).set(as('community')).expect(403);
  await api.delete(`/api/organizer/events/${body.event.id}`).set(as('organizer')).expect(204);
});

test('booking respects capacity, even when requests race', async () => {
  const { body } = await api.post('/api/organizer/events').set(as('organizer')).send(newEvent()).expect(201);
  const url = `/api/events/${body.event.id}/book`;
  await api.post(url).set(as('user')).send({ quantity: 0 }).expect(400);
  const results = await Promise.all([1, 2].map(() => api.post(url).set(as('user')).send({ quantity: 2 })));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  const after = await api.get(`/api/events/${body.event.id}`).expect(200);
  assert.equal(after.body.event.ticketsLeft, 1);
  await api.delete(`/api/organizer/events/${body.event.id}`).set(as('organizer')).expect(409);
});

test('admin verifies organizers and features events', async () => {
  await api.get('/api/admin/overview').set(as('organizer')).expect(403);
  const { body } = await api.get('/api/admin/overview').set(as('admin')).expect(200);
  const pending = body.organizers.find((o) => o.verificationRequested);
  await api.put(`/api/admin/organizers/${pending.id}/verified`).set(as('admin')).send({ verified: true }).expect(200);
  assert.ok((await list('?verified=1')).some((e) => e.organizer.name === pending.name));
  const event = (await list()).find((e) => !e.featured);
  await api.put(`/api/admin/events/${event.id}/featured`).set(as('admin')).send({ featured: true }).expect(200);
  assert.ok((await list('?featured=1')).some((e) => e.id === event.id));
});

test('unknown ids and routes return 404', async () => {
  await api.get('/api/events/nope').expect(404);
  await api.get('/api/nothing').expect(404);
});
