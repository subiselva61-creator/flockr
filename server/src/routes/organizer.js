import { Router } from 'express';
import { publicUser, requireAuth } from '../auth.js';
import { Booking, CATEGORIES, Event } from '../models.js';
import { publicEvent } from '../serialize.js';
import { assertId, HttpError, httpUrl, rigaToUtc, str } from '../util.js';

const router = Router();
router.use(requireAuth('organizer', 'admin'));

/** Builds the fields an organizer is allowed to set. Anything else (featured, sold...) is ignored. */
function eventInput(body) {
  const required = (key, label) => {
    const value = str(body[key]);
    if (!value) throw new HttpError(400, `${label} is required`);
    return value;
  };
  const number = (value, label, min, max) => {
    const n = Number(value);
    if (value === '' || value == null || !Number.isFinite(n) || n < min || n > max) throw new HttpError(400, `${label} must be between ${min} and ${max}`);
    return n;
  };

  const startsAt = rigaToUtc(body.startsAt);
  const endsAt = rigaToUtc(body.endsAt);
  if (!startsAt || !endsAt) throw new HttpError(400, 'Start and end time are required');
  if (endsAt <= startsAt) throw new HttpError(400, 'The event must end after it starts');
  if (!CATEGORIES.includes(body.category)) throw new HttpError(400, 'Choose a category');
  const description = { en: str(body.description?.en), lv: str(body.description?.lv), ru: str(body.description?.ru) };
  if (!description.en) throw new HttpError(400, 'An English description is required');
  if (Object.values(description).some((d) => d.length > 4000)) throw new HttpError(400, 'Descriptions are limited to 4000 characters');

  const hasCapacity = body.capacity !== '' && body.capacity != null;
  return {
    title: required('title', 'Title'),
    description,
    category: body.category,
    tags: (Array.isArray(body.tags) ? body.tags : str(body.tags).split(',')).map(str).filter(Boolean).slice(0, 8),
    venue: required('venue', 'Venue'),
    neighbourhood: required('neighbourhood', 'Neighbourhood'),
    location: {
      lat: number(body.location?.lat, 'Latitude', 55.6, 58.1),
      lng: number(body.location?.lng, 'Longitude', 20.9, 28.3),
    },
    startsAt,
    endsAt,
    price: number(body.price, 'Price', 0, 10000),
    capacity: hasCapacity ? Math.floor(number(body.capacity, 'Capacity', 0, 1_000_000)) : null,
    imageUrl: httpUrl(body.imageUrl, 'Image URL'),
    website: httpUrl(body.website, 'Website'),
  };
}

async function ownEvent(req) {
  const event = await Event.findById(assertId(req.params.id));
  if (!event) throw new HttpError(404, 'Event not found');
  if (req.user.role !== 'admin' && !event.organizer.equals(req.user._id)) throw new HttpError(403, 'Not your event');
  return event;
}

const present = async (event) => publicEvent(await event.populate('organizer', 'organizer'));

router.get('/events', async (req, res) => {
  const events = await Event.find({ organizer: req.user._id }).sort({ startsAt: -1 }).populate('organizer', 'organizer').lean();
  const sales = await Booking.aggregate([
    { $match: { event: { $in: events.map((e) => e._id) } } },
    { $group: { _id: '$event', tickets: { $sum: '$quantity' }, revenue: { $sum: { $multiply: ['$quantity', '$unitPrice'] } }, commission: { $sum: '$commission' } } },
  ]);
  res.json({
    events: events.map((e) => {
      const s = sales.find((x) => x._id.equals(e._id));
      return { ...publicEvent(e), featureRequested: e.featureRequested, sales: { tickets: s?.tickets || 0, revenue: s?.revenue || 0, commission: s?.commission || 0 } };
    }),
  });
});

router.post('/events', async (req, res) => {
  const event = await Event.create({ ...eventInput(req.body), organizer: req.user._id });
  res.status(201).json({ event: await present(event) });
});

router.put('/events/:id', async (req, res) => {
  const event = await ownEvent(req);
  event.set(eventInput(req.body));
  await event.save();
  res.json({ event: await present(event) });
});

router.delete('/events/:id', async (req, res) => {
  const event = await ownEvent(req);
  if (await Booking.exists({ event: event._id })) throw new HttpError(409, 'Tickets have been reserved for this event, so it cannot be deleted');
  await event.deleteOne();
  res.status(204).end();
});

router.post('/events/:id/feature-request', async (req, res) => {
  const event = await ownEvent(req);
  event.featureRequested = !event.featured;
  await event.save();
  res.json({ ok: true });
});

router.post('/verification-request', async (req, res) => {
  if (!req.user.organizer?.verified) {
    req.user.organizer.verificationRequested = true;
    await req.user.save();
  }
  res.json({ user: publicUser(req.user) });
});

export default router;
