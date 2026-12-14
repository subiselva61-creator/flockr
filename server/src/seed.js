import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { config } from './config.js';
import { connect, disconnect } from './db.js';
import { Booking, Event, Sync, User } from './models.js';
import { rigaToUtc } from './util.js';

/** Local test accounts only. seed() never runs in production. */
export const DEMO_PASSWORD = 'flockr-demo-2026';

// Sample events and organizers are made up; venues are real Riga places so the map looks right.
const places = {
  spikeri: ['Spīķeri Quarter', 'Maskavas forštate', 56.9423, 24.1178],
  andrejsala: ['Andrejsala Pier', 'Andrejsala', 56.9668, 24.0952],
  kalnciema: ['Kalnciema Quarter', 'Āgenskalns', 56.9466, 24.0701],
  vef: ['VEF Quarter', 'Teika', 56.9693, 24.1621],
  tallinas: ['Tallinas Quarter', 'Centrs', 56.9612, 24.1335],
  esplanade: ['Esplanāde Park', 'Centrs', 56.9556, 24.1147],
  dome: ['Dome Square', 'Vecrīga', 56.9492, 24.1045],
  uzvaras: ['Uzvaras Park', 'Pārdaugava', 56.9378, 24.0853],
  lastadija: ['Lastādija', 'Maskavas forštate', 56.9401, 24.1231],
  tirgus: ['Āgenskalns Market', 'Āgenskalns', 56.9394, 24.0689],
};

// [title, category, place, days from today, start hour, duration h, price, organizer, featured, tags, en, lv, ru]
const events = [
  ['Riga Winter Jazz Nights', 'music', 'spikeri', 4, 19, 4, 25, 0, true, ['jazz', 'live'], 'Three sets of local and visiting jazz players, with a late jam session.', 'Trīs vietējo un viesmākslinieku džeza uzstāšanās un vēlā džema sesija.', 'Три сета местных и приезжих джазменов и поздний джем.'],
  ['Tech House Night', 'nightlife', 'tallinas', 5, 22, 6, 12, 1, false, ['electronic', 'dj'], 'Four DJs, two rooms and a sound system built for low end.', 'Četri dīdžeji, divas zāles un jaudīga skaņas sistēma.', 'Четыре диджея, два зала и мощный звук.'],
  ['Old Town Christmas Market', 'market', 'dome', 1, 11, 9, 0, 2, true, ['christmas', 'crafts'], 'Craft stalls, mulled drinks and choir performances under the Dome spire.', 'Amatnieku stendi, karstvīns un koru uzstāšanās pie Doma.', 'Ремесленные лавки, горячие напитки и хоры у Домского собора.'],
  ['Design & Craft Sunday', 'market', 'kalnciema', 6, 10, 6, 0, 2, false, ['crafts', 'design'], 'Meet Latvian designers and take home something made by hand.', 'Satiec latviešu dizainerus un atrodi roku darbu.', 'Латвийские дизайнеры и вещи ручной работы.'],
  ['Dirty Strings Live', 'music', 'lastadija', 6, 20, 3, 10, 1, false, ['rock', 'live'], 'A loud, sweaty rock night with two Riga bands.', 'Skaļš rokmūzikas vakars ar divām Rīgas grupām.', 'Громкий рок-вечер с двумя рижскими группами.'],
  ['Morning Flow Yoga', 'wellness', 'vef', 2, 9, 2, 8, 3, false, ['yoga'], 'An all-levels class to start the day. Bring a mat.', 'Nodarbība visiem līmeņiem. Paņem līdzi paklājiņu.', 'Занятие для любого уровня. Возьмите коврик.'],
  ['Baltic Builders Meetup', 'tech', 'vef', 8, 18, 3, 0, 3, false, ['startups', 'networking'], 'Short talks from founders and developers, then open networking.', 'Īsas dibinātāju un izstrādātāju runas un tīklošanās.', 'Короткие доклады основателей и разработчиков и нетворкинг.'],
  ['Northern Lights Art Walk', 'art', 'tallinas', 12, 16, 5, 6, 0, false, ['exhibition', 'light'], 'Light installations across the quarter, with artists on site.', 'Gaismas instalācijas visā kvartālā kopā ar māksliniekiem.', 'Световые инсталляции по всему кварталу и встречи с художниками.'],
  ['Street Food Winter Edition', 'food', 'tirgus', 13, 12, 8, 0, 2, false, ['streetfood', 'local'], 'Twenty kitchens serving warm plates inside the market hall.', 'Divdesmit virtuves ar siltiem ēdieniem tirgus paviljonā.', 'Двадцать кухонь с горячими блюдами в павильоне рынка.'],
  ['New Year on the Pier', 'festival', 'andrejsala', 17, 21, 6, 35, 1, true, ['newyear', 'dj', 'outdoor'], 'Fireworks over the Daugava, heated tents and music until three.', 'Salūts virs Daugavas, apsildāmas teltis un mūzika līdz trijiem.', 'Салют над Даугавой, тёплые шатры и музыка до трёх ночи.'],
  ['Frozen Park Run', 'sport', 'uzvaras', 19, 11, 2, 5, 3, false, ['running', 'outdoor'], 'A friendly 5 km loop, timed, with hot tea at the finish.', 'Draudzīgs 5 km skrējiens ar laika uzskaiti un karstu tēju.', 'Дружеский забег на 5 км с хронометражем и горячим чаем.'],
  ['Stories of the City', 'culture', 'esplanade', 22, 17, 2, 7, 0, false, ['walking', 'history'], 'An evening walking tour through the Art Nouveau streets.', 'Vakara pastaiga pa jūgendstila ielām.', 'Вечерняя прогулка по улицам югендстиля.'],
  ['Candlelight Strings', 'culture', 'dome', 26, 19, 2, 18, 0, false, ['classical', 'live'], 'A string quartet performing by candlelight.', 'Stīgu kvartets sveču gaismā.', 'Струнный квартет при свечах.'],
  ['Autumn Indie Weekender', 'festival', 'spikeri', -40, 17, 7, 20, 0, false, ['indie', 'live'], 'Last season’s two-stage indie weekend.', 'Pagājušās sezonas indie nedēļas nogale.', 'Инди-уикенд прошлого сезона.'],
];

const pad = (n) => String(n).padStart(2, '0');
function inDays(days, hour) {
  const d = new Date(Date.now() + days * 86_400_000);
  const day = d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Riga' });
  return rigaToUtc(`${day}T${pad(hour)}:00`);
}

/** Test accounts, plus made-up events for the automated tests. The app itself imports real ones. */
export async function seed({ events: withEvents = true } = {}) {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const account = (name, email, role, organizer, extra) => ({ name, email, role, passwordHash, organizer, ...extra });
  const organizers = await User.create([
    account('Demo Organizer', 'organizer@flockr.test', 'organizer', { name: 'Daugava Sessions', verified: true }),
    account('Night Crew', 'night@flockr.test', 'organizer', { name: 'Low Tide Collective', verified: true }),
    account('Market Team', 'market@flockr.test', 'organizer', { name: 'Quarter Markets', verified: false, verificationRequested: true }),
    account('Community Team', 'community@flockr.test', 'organizer', { name: 'Riga Community Hub', verified: false }),
  ]);
  await User.create([
    account('Demo Admin', 'admin@flockr.test', 'admin'),
    account('Demo Visitor', 'user@flockr.test', 'user', undefined, { interests: ['music', 'art'] }),
  ]);

  if (!withEvents) return;

  await Event.create(
    events.map(([title, category, place, days, hour, length, price, org, featured, tags, en, lv, ru]) => {
      const [venue, neighbourhood, lat, lng] = places[place];
      const startsAt = inDays(days, hour);
      return {
        title,
        category,
        tags,
        venue,
        neighbourhood,
        location: { lat, lng },
        startsAt,
        endsAt: new Date(startsAt.getTime() + length * 3_600_000),
        price,
        capacity: price ? 200 : null,
        featured,
        organizer: organizers[org]._id,
        description: { en, lv, ru },
      };
    }),
  );
}

/** Creates the first admin from ADMIN_EMAIL / ADMIN_PASSWORD (used in production). */
export async function ensureAdmin() {
  const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = process.env;
  if (!email || !password || (await User.exists({ role: 'admin' }))) return;
  if (password.length < 12) throw new Error('ADMIN_PASSWORD must be at least 12 characters');
  await User.create({ name: 'Admin', email, role: 'admin', passwordHash: await bcrypt.hash(password, 12) });
}

// `npm run seed` wipes the database and reloads the sample data.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (config.production) throw new Error('Refusing to seed in production');
  if (!process.argv.includes('--reset')) throw new Error('Run with --reset to confirm wiping the database');
  await connect();
  await Promise.all([User.deleteMany({}), Event.deleteMany({}), Booking.deleteMany({}), Sync.deleteMany({})]);
  await seed({ events: false });
  await disconnect();
  console.log('Database reset. Events are imported when the app starts.');
}
