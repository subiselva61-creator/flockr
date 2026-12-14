import { Router } from 'express';
import { requireAuth } from '../auth.js';
import { Booking, Event, User } from '../models.js';
import { publicEvent } from '../serialize.js';
import { assertId, HttpError } from '../util.js';

const router = Router();
router.use(requireAuth('admin'));

router.get('/overview', async (_req, res) => {
  const [organizers, events, totals, users] = await Promise.all([
    User.find({ role: 'organizer' }).sort({ 'organizer.verificationRequested': -1, 'organizer.name': 1 }).lean(),
    Event.find({ endsAt: { $gte: new Date() }, $or: [{ featured: true }, { featureRequested: true }] }).populate('organizer', 'organizer').lean(),
    Booking.aggregate([{ $group: { _id: null, tickets: { $sum: '$quantity' }, commission: { $sum: '$commission' } } }]),
    User.countDocuments(),
  ]);
  res.json({
    organizers: organizers.map((o) => ({ id: String(o._id), email: o.email, ...o.organizer })),
    featured: events.map((e) => ({ ...publicEvent(e), featureRequested: e.featureRequested })),
    stats: { users, tickets: totals[0]?.tickets || 0, commission: totals[0]?.commission || 0 },
  });
});

router.put('/organizers/:id/verified', async (req, res) => {
  const user = await User.findOne({ _id: assertId(req.params.id), role: 'organizer' });
  if (!user) throw new HttpError(404, 'Organizer not found');
  user.organizer.verified = req.body.verified === true;
  user.organizer.verificationRequested = false;
  await user.save();
  res.json({ ok: true });
});

router.put('/events/:id/featured', async (req, res) => {
  const event = await Event.findByIdAndUpdate(assertId(req.params.id), { featured: req.body.featured === true, featureRequested: false });
  if (!event) throw new HttpError(404, 'Event not found');
  res.json({ ok: true });
});

export default router;
