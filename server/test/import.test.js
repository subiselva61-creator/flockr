import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';

process.env.JWT_SECRET = 'test-secret';
const { createApp } = await import('../src/app.js');
const { importEvents } = await import('../src/import/liveriga.js');
const { parseEvent, parseListing } = await import('../src/import/parse.js');

// Made-up pages with the same markup as LiveRiga.
const card = (p) => `<a class="card card-item"\n   href="${p}"\n >x</a>`;
const page = ({ title, aside, block = '', head = '' }) =>
  `<html><head>${head}</head><body><h1 class="head-title">${title}</h1>
<section class="buy-ticket">${block}</section><aside class="event-aside">${aside}</aside></body></html>`;
const contacts = `<dl><dt>Place:</dt><dd><span class="location">Test Hall</span></dd><dt>Address:</dt><dd>Testa iela 1</dd>
<dt>web:</dt><dd><a href="https://example.org/a" target="_blank">example.org</a></dd></dl>
<a href="https://www.google.com/maps/search/?api=1&query=56.95,24.11">map</a>`;

const REPEATING = '/en/visit/events/opera-ballet/test-opera';
const EXHIBITION = '/en/visit/events/exhibitions/test-show';
const pages = {
  [REPEATING]: page({
    title: 'Test &quot;Opera&quot;',
    head: '<meta property="og:image" content="https://www.liveriga.com/userfiles/images/opera.jpg?w=1200">',
    aside: `All dates <span>10 Jan 2035 19:00</span><span>20 Jan 2035 18:00</span>
      <div class="info-price"><h4>Tickets:</h4><p>EUR 18.00 - EUR 75.00</p><a href="https://example.org/buy" class="btn buy-btn">Buy</a></div>${contacts}`,
  }),
  [EXHIBITION]: page({
    title: 'Test Show',
    block: '<div class="event-place "><span>Test Hall</span><span>01.06.2020 - 01.06.2035</span></div><img data-src="/userfiles/images/show.jpg?w=780&mode=crop" alt="">',
    aside: `<div class="info-price"><p>Free entrance</p></div>${contacts}`,
  }),
};
let listed = [REPEATING, EXHIBITION];
const fetchPage = async (url) => {
  const path = new URL(url).pathname;
  return path === '/en/3-events' ? listed.map(card).join('') : pages[path];
};
const options = { fetchPage, delay: 0, log: () => {}, locator: async (e) => ({ location: e.location, neighbourhood: 'Centrs' }) };

let mongo;
let api;
before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri('import'));
  await mongoose.model('Event').init();
  api = request(createApp());
});
after(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

test('reads dates, prices and links from the pages', () => {
  assert.deepEqual(parseListing(card(REPEATING) + card(REPEATING)), [REPEATING]);
  const opera = parseEvent(pages[REPEATING], REPEATING);
  assert.equal(opera.title, 'Test "Opera"');
  assert.equal(opera.category, 'theatre');
  assert.equal(opera.occurrences.length, 2);
  assert.equal(opera.occurrences[0].startsAt.toISOString(), '2035-01-10T17:00:00.000Z');
  assert.deepEqual([opera.price, opera.priceMax, opera.ticketUrl], [18, 75, 'https://example.org/buy']);
  assert.equal(opera.imageUrl, 'https://www.liveriga.com/userfiles/images/opera.jpg');
  assert.deepEqual(opera.location, { lat: 56.95, lng: 24.11 });
  const show = parseEvent(pages[EXHIBITION], EXHIBITION);
  assert.equal(show.price, 0);
  assert.equal(show.occurrences[0].hasTime, false);
  assert.equal(show.imageUrl, 'https://www.liveriga.com/userfiles/images/show.jpg');
  assert.equal(parseEvent('<h1>No dates</h1>', REPEATING), null);
});

test('imports without duplicates, filters on real dates and removes withdrawn events', async () => {
  assert.equal((await importEvents(options)).saved, 2);
  await importEvents(options);
  const all = (await api.get('/api/events?sort=date').expect(200)).body.events;
  assert.deepEqual(all.map((e) => e.title), ['Test "Opera"', 'Test Show']); // exhibitions sort last
  assert.equal(all[0].source.name, 'LiveRiga');

  // Between the two performances only the exhibition is on.
  const between = (await api.get('/api/events?from=2035-01-12&to=2035-01-15')).body.events;
  assert.deepEqual(between.map((e) => e.title), ['Test Show']);
  const second = (await api.get('/api/events?from=2035-01-20&to=2035-01-20&category=theatre')).body.events;
  assert.equal(second[0].startsAt, '2035-01-20T16:00:00.000Z');

  listed = [EXHIBITION];
  assert.equal((await importEvents(options)).removed, 1);
  listed = [];
  await assert.rejects(importEvents(options));
  assert.equal((await api.get('/api/events')).body.total, 1);
});
