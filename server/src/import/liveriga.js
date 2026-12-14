import { Event, Sync } from '../models.js';
import { createLocator } from './locate.js';
import { pageCount, parseEvent, parseListing } from './parse.js';

const SITE = 'https://www.liveriga.com';
const AGENT = 'FlockrBot/1.0 (Riga event discovery; student project)';
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function download(url) {
  const res = await fetch(url, { headers: { 'User-Agent': AGENT }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${res.status} from ${url}`);
  return res.text();
}

let running = null;

/** Brings the database in line with LiveRiga's listings. Only one run at a time. */
export function importEvents(options) {
  running ??= run(options).finally(() => (running = null));
  return running;
}

async function run({ fetchPage = download, delay = 1000, locator = createLocator(), log = console.log } = {}) {
  const first = await fetchPage(`${SITE}/en/3-events`);
  const paths = new Set(parseListing(first));
  for (let page = 2; page <= Math.min(pageCount(first), 40); page++) {
    await sleep(delay);
    parseListing(await fetchPage(`${SITE}/en/3-events?page=${page}`)).forEach((p) => paths.add(p));
  }
  // An empty listing means the site changed or is broken: keep what we have.
  if (!paths.size) throw new Error('No events found on the listing page; the site layout may have changed');
  log(`Importing ${paths.size} events from LiveRiga…`);

  let saved = 0;
  let failed = 0;
  for (const path of paths) {
    await sleep(delay); // one request a second: be a polite visitor
    try {
      const facts = parseEvent(await fetchPage(SITE + path), path);
      if (!facts) {
        failed++;
        continue;
      }
      const { externalId, ...event } = facts;
      const existing = await Event.findOne({ 'source.externalId': externalId });
      const place = await locator(event, existing);
      const doc = existing || new Event();
      doc.set({
        ...event,
        ...place,
        // Keep earlier performances, which the source stops listing once they are over.
        occurrences: [...(existing?.occurrences || []).filter((o) => o.endsAt < new Date() && o.startsAt < event.occurrences[0].startsAt), ...event.occurrences],
        source: { name: 'LiveRiga', url: SITE + path, externalId, seenAt: new Date() },
      });
      await doc.save();
      saved++;
    } catch (error) {
      failed++;
      log(`Skipped ${path}: ${error.message}`);
    }
  }

  // Upcoming events that have left the listing were cancelled or withdrawn.
  // Skipped after a bad run, so an outage can't empty the site.
  let removed = 0;
  if (saved > paths.size * 0.8) {
    const listed = [...paths].map((p) => `liveriga:${p}`);
    removed = (await Event.deleteMany({ 'source.name': 'LiveRiga', 'source.externalId': { $nin: listed }, endsAt: { $gte: new Date() } })).deletedCount;
  }
  if (saved) await Sync.updateOne({ _id: 'liveriga' }, { at: new Date(), saved, failed }, { upsert: true });
  log(`Import finished: ${saved} saved, ${failed} skipped, ${removed} removed.`);
  return { found: paths.size, saved, failed, removed };
}

/** Imports now if the data is stale, then keeps refreshing while the server runs.
 *  Default: refresh at least every 30 minutes so new LiveRiga events (with photos,
 *  venues and map coordinates) appear without a manual import. */
export function scheduleImports(minutes = 30) {
  const age = minutes * 60_000;
  const refresh = async () => {
    try {
      const last = await Sync.findById('liveriga');
      if (!last || Date.now() - last.at >= age) await importEvents();
    } catch (error) {
      console.error(`Event import failed: ${error.message}`);
    }
  };
  refresh();
  setInterval(refresh, Math.min(age, 10 * 60_000)).unref();
}
