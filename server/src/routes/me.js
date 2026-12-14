import { Router } from 'express';
import { publicUser, requireAuth } from '../auth.js';
import { Booking, CATEGORIES, Event } from '../models.js';
import { recommend } from '../recommend.js';
import { publicEvent } from '../serialize.js';
import { assertId, HttpError } from '../util.js';

const router = Router();
router.use(requireAuth());

router.get('/library', async (req, res) => {
  const populate = { path: 'organizer', select: 'organizer' };
  const [saved, attended, bookings] = await Promise.all([
    Event.find({ _id: { $in: req.user.saved } }).sort({ startsAt: 1 }).populate(populate).lean(),
    Event.find({ _id: { $in: req.user.attended } }).sort({ startsAt: -1 }).populate(populate).lean(),
    Booking.find({ user: req.user._id }).sort({ createdAt: -1 }).populate({ path: 'event', populate }).lean(),
  ]);
  res.json({
    saved: saved.map((e) => publicEvent(e)),
    attended: attended.map((e) => publicEvent(e)),
    bookings: bookings
      .filter((b) => b.event)
      .map((b) => ({ id: String(b._id), code: b.code, quantity: b.quantity, total: b.unitPrice * b.quantity, event: publicEvent(b.event) })),
  });
});

/** PUT adds the event to the list, DELETE removes it. */
for (const list of ['saved', 'attended']) {
  router.put(`/${list}/:id`, async (req, res) => {
    const event = await Event.findById(assertId(req.params.id)).select('startsAt');
    if (!event) throw new HttpError(404, 'Event not found');
    if (list === 'attended' && event.startsAt > new Date()) throw new HttpError(400, 'This event has not started yet');
    req.user[list].addToSet(event._id);
    await req.user.save();
    res.json({ user: publicUser(req.user) });
  });
  router.delete(`/${list}/:id`, async (req, res) => {
    req.user[list].pull(assertId(req.params.id));
    await req.user.save();
    res.json({ user: publicUser(req.user) });
  });
}

router.put('/interests', async (req, res) => {
  if (!Array.isArray(req.body.interests)) throw new HttpError(400, 'interests must be a list');
  req.user.interests = CATEGORIES.filter((c) => req.body.interests.includes(c));
  await req.user.save();
  res.json({ user: publicUser(req.user) });
});

router.get('/recommendations', async (req, res) => {
  const results = await recommend(req.user);
  res.json({ recommendations: results.map((r) => ({ reason: r.reason, event: publicEvent(r.event) })) });
});

export default router;
