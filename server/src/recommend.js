import { Booking, Event } from './models.js';

/**
 * Scores upcoming events against what the user told us (interests) and did
 * (saved, attended, booked). Returns the best matches with the reason for each.
 */
export async function recommend(user, limit = 6) {
  const bookedIds = (await Booking.find({ user: user._id }).distinct('event')).map(String);
  const historyIds = [...new Set([...user.saved.map(String), ...user.attended.map(String), ...bookedIds])];
  const history = await Event.find({ _id: { $in: historyIds } }).select('category tags neighbourhood').lean();

  const weight = { category: {}, tag: {}, area: {} };
  const bump = (bucket, key, by) => (bucket[key] = (bucket[key] || 0) + by);
  const attended = new Set([...user.attended.map(String), ...bookedIds]);
  for (const e of history) {
    const strength = attended.has(String(e._id)) ? 2 : 1;
    bump(weight.category, e.category, strength);
    if (e.neighbourhood) bump(weight.area, e.neighbourhood, strength * 0.25);
    for (const t of e.tags) bump(weight.tag, t, strength * 0.5);
  }

  const candidates = await Event.find({ endsAt: { $gte: new Date() }, _id: { $nin: historyIds } })
    .populate('organizer', 'organizer')
    .sort({ startsAt: 1 })
    .lean();

  return candidates
    .map((e) => {
      const interest = user.interests.includes(e.category) ? 3 : 0;
      const past = weight.category[e.category] || 0;
      const tags = e.tags.reduce((n, t) => n + (weight.tag[t] || 0), 0);
      const score = interest + past + tags + (weight.area[e.neighbourhood] || 0);
      const reason = interest ? 'interest' : past || tags ? 'history' : 'area';
      return { event: e, score, reason };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.event.startsAt - b.event.startsAt)
    .slice(0, limit);
}
