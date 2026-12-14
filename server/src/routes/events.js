import crypto from 'node:crypto';
import { Router } from 'express';
import { requireAuth } from '../auth.js';
import { config } from '../config.js';
import { Booking, CATEGORIES, Event, Sync, User } from '../models.js';
import { isOngoing, nextOccurrence, publicEvent } from '../serialize.js';
import { assertId, escapeRegex, HttpError, nextDay, rigaToUtc, str } from '../util.js';

const router = Router();

/** Vercel Cron (GET) refreshes LiveRiga events, photos and map coordinates. */
router.get('/cron/import', async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== `Bearer ${secret}`) throw new HttpError(401, 'Unauthorized');
  const { importEvents } = await import('../import/liveriga.js');
  res.json(await importEvents());
});

router.get('/meta', async (_req, res) => {
  const [neighbourhoods, counts, sync] = await Promise.all([
    Event.distinct('neighbourhood', { endsAt: { $gte: new Date() } }),
    Event.aggregate([{ $match: { endsAt: { $gte: new Date() } } }, { $group: { _id: '$category', n: { $sum: 1 } } }]),
    Sync.findById('liveriga').lean(),
  ]);
  res.json({
    categories: CATEGORIES.map((id) => ({ id, count: counts.find((c) => c._id === id)?.n || 0 })),
    neighbourhoods: neighbourhoods.filter(Boolean).sort((a, b) => a.localeCompare(b, 'lv')),
    updatedAt: sync?.at || null,
  });
});

router.get('/events', async (req, res) => {
  const q = req.query;
  const filter = {};
  const and = [];

  // An event matches a date range if one of its dates falls inside it.
  const from = rigaToUtc(str(q.from));
  const to = str(q.to) && rigaToUtc(str(q.to)) ? rigaToUtc(nextDay(str(q.to))) : null;
  const past = str(q.when) === 'past';
  const window = { from: past ? 0 : Math.max(Date.now(), from?.getTime() ?? 0), to: to?.getTime() ?? Infinity };
  if (past) {
    filter.endsAt = { $lt: new Date() };
  } else {
    filter.endsAt = { $gte: new Date(window.from) };
    filter.occurrences = { $elemMatch: { endsAt: { $gte: new Date(window.from) }, ...(to && { startsAt: { $lt: to } }) } };
  }

  const categories = str(q.category).split(',').filter((c) => CATEGORIES.includes(c));
  if (categories.length) filter.category = { $in: categories };
  if (str(q.neighbourhood)) filter.neighbourhood = str(q.neighbourhood);
  if (str(q.free) === '1') filter.price = 0;
  else if (str(q.maxPrice) && Number.isFinite(Number(q.maxPrice))) filter.price = { $lte: Number(q.maxPrice) };
  if (str(q.featured) === '1') filter.featured = true;
  if (str(q.verified) === '1') {
    filter.organizer = { $in: await User.find({ 'organizer.verified': true }).distinct('_id') };
  }

  const search = str(q.q).slice(0, 80);
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    const organizers = await User.find({ 'organizer.name': rx }).distinct('_id');
    and.push({ $or: [{ title: rx }, { venue: rx }, { tags: rx }, { 'description.en': rx }, { 'description.lv': rx }, { 'description.ru': rx }, { address: rx }, { organizer: { $in: organizers } }] });
  }
  if (and.length) filter.$and = and;

  const limit = Math.min(Math.max(parseInt(q.limit, 10) || 50, 1), 500);

  // Sorted here because the date that counts is each event's next one, which changes over time.
  // Running exhibitions go after dated events, closing soonest first.
  const found = await Event.find(filter).populate('organizer', 'organizer').lean();
  const rows = found.map((e) => {
    const next = nextOccurrence(e, window.from, window.to);
    const ongoing = !past && isOngoing(next);
    return { e, ongoing, at: ongoing ? next.endsAt : next.startsAt };
  });
  const byDate = (a, b) => (past ? b.at - a.at : a.ongoing - b.ongoing || a.at - b.at);
  const sorts = {
    date: byDate,
    price: (a, b) => (a.e.price ?? Infinity) - (b.e.price ?? Infinity) || byDate(a, b),
    featured: (a, b) => b.e.featured - a.e.featured || byDate(a, b),
  };
  rows.sort(sorts[str(q.sort)] || sorts.featured);
  const wanted = str(q.ongoing);
  const matching = wanted ? rows.filter((r) => r.ongoing === (wanted === '1')) : rows;
  res.json({ events: matching.slice(0, limit).map((r) => publicEvent(r.e, window)), total: matching.length });
});

async function findEvent(id) {
  const event = await Event.findById(assertId(id)).populate('organizer', 'organizer').lean();
  if (!event) throw new HttpError(404, 'Event not found');
  return event;
}

router.get('/events/:id', async (req, res) => {
  res.json({ event: publicEvent(await findEvent(req.params.id)) });
});

// Ticket reservation. No money is taken: the commission is recorded for reporting only.
router.post('/events/:id/book', requireAuth(), async (req, res) => {
  const quantity = Number(req.body.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) throw new HttpError(400, 'Choose between 1 and 10 tickets');
  const event = await findEvent(req.params.id);
  if (event.source?.name) throw new HttpError(400, 'Tickets for this event are sold by the organizer');
  if (event.endsAt < new Date()) throw new HttpError(400, 'This event has already ended');

  // Count the tickets in the same operation that checks capacity, so two buyers can't oversell.
  const reserved = await Event.findOneAndUpdate(
    { _id: event._id, $or: [{ capacity: null }, { $expr: { $lte: [{ $add: ['$sold', quantity] }, '$capacity'] } }] },
    { $inc: { sold: quantity } },
  );
  if (!reserved) throw new HttpError(409, 'Not enough tickets left');

  const booking = await Booking.create({
    user: req.user._id,
    event: event._id,
    quantity,
    unitPrice: event.price ?? 0,
    commission: Math.round((event.price ?? 0) * quantity * config.commissionRate * 100) / 100,
    code: `FLK-${crypto.randomBytes(5).toString('hex').toUpperCase()}`,
  });
  res.status(201).json({ booking: { id: String(booking._id), code: booking.code, quantity, total: (event.price ?? 0) * quantity } });
});

export default router;
