const LONG = 2 * 86_400_000;

/** The date to show: the first occurrence that has not ended (within the window, if given). */
export function nextOccurrence(e, from = Date.now(), to = Infinity) {
  const all = e.occurrences?.length ? e.occurrences : [{ startsAt: e.startsAt, endsAt: e.endsAt, hasTime: true }];
  return all.find((o) => o.endsAt >= from && o.startsAt < to) || all.at(-1);
}

/** A running multi-day event such as an exhibition. */
export const isOngoing = (o, now = Date.now()) => o.startsAt < now && o.endsAt - o.startsAt > LONG;

export function publicEvent(e, window = {}) {
  const org = e.organizer?.organizer;
  const next = nextOccurrence(e, window.from, window.to);
  return {
    id: String(e._id),
    title: e.title,
    description: e.description,
    category: e.category,
    tags: e.tags,
    venue: e.venue,
    address: e.address,
    neighbourhood: e.neighbourhood,
    location: e.location?.lat != null ? e.location : null,
    startsAt: next.startsAt,
    endsAt: next.endsAt,
    hasTime: next.hasTime !== false,
    multiDay: next.endsAt - next.startsAt > LONG,
    dates: (e.occurrences || []).filter((o) => o.endsAt >= Date.now()).map((o) => ({ startsAt: o.startsAt, hasTime: o.hasTime !== false })),
    price: e.price,
    priceMax: e.priceMax,
    capacity: e.capacity,
    ticketsLeft: e.capacity == null ? null : Math.max(0, e.capacity - e.sold),
    imageUrl: e.imageUrl,
    website: e.website,
    ticketUrl: e.ticketUrl,
    source: e.source?.name ? { name: e.source.name, url: e.source.url } : null,
    featured: e.featured,
    organizer: e.organizer
      ? { id: String(e.organizer._id ?? e.organizer), name: org?.name || 'Organizer', verified: Boolean(org?.verified) }
      : null,
  };
}
