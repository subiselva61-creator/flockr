# Flockr

Event discovery for Riga, built from the Flockr pitch deck: React, Node.js/Express and MongoDB.

## Run it

Needs Node.js 22 or newer. From this folder:

    npm install
    npm run dev

Open http://localhost:5173. With no `MONGODB_URI` set, a local MongoDB is downloaded on the
first run and keeps its data in `server/.data/db`. Give it a few seconds to start; if the page
says it cannot reach the server, refresh.

| Command | What it does |
|---|---|
| `npm run dev` | API on :4000 and website on :5173, reloading on changes |
| `npm test` | API tests against a throwaway database |
| `npm run build`, then `npm start` | One server on :4000 serving the built site and API |
| `npm run seed` | Wipe the local database, keeping only the test accounts (stop the app first) |
| `npm run import` | Refresh events from LiveRiga now (stop the app first) |

## Real events

Events are imported from [LiveRiga](https://www.liveriga.com/en/3-events), Riga's official tourism
portal: when the app starts, if the data is more than six hours old, and then every six hours while
it runs. `npm run import` refreshes immediately (stop the app first). Set `IMPORT_EVENTS=off` to disable.

Only facts are imported (title, dates, place, price, ticket link), each credited and linked back.
Their descriptions and photos are not copied. LiveRiga reserves all rights and publishes no API or
reuse licence, so **ask for written permission before putting this online**
(draft: `liveriga-permission-request.md`). Requests are limited to one a second.

Coordinates and neighbourhoods come from OpenStreetMap's Nominatim and are cached.

If the import stops finding events, LiveRiga has probably changed its page layout: the parsing is in
`server/src/import/parse.js`. Existing events are kept when that happens.

## Install it as an app

    npm run build
    npm start

Open http://localhost:4000 in Chrome or Edge and choose **Install** in the address bar. The server
must be running for fresh events. Installing on a phone needs the app hosted with HTTPS.

## Test accounts (local only)

Password for all of them: `flockr-demo-2026`

| Email | Role |
|---|---|
| user@flockr.test | Visitor |
| organizer@flockr.test | Verified organizer |
| market@flockr.test | Organizer waiting for verification |
| admin@flockr.test | Admin (verifies organizers, features events) |

## Database

- **users**: account, role, interests, `saved` and `attended` event references, embedded organizer profile
- **events**: localized description (en/lv/ru), category, venue, location, every performance date, price range, capacity, tickets sold, and either an organizer reference or the import source
- **places**, **syncs**: cached map lookups and the time of the last import
- **bookings**: user and event references, quantity, price paid, 10% commission, ticket code

## API

| Method and path | Who |
|---|---|
| `POST /api/auth/register`, `/login`, `GET /api/auth/me` | anyone / signed in |
| `GET /api/events` (`q, category, neighbourhood, from, to, maxPrice, free, verified, featured, when=past, sort, limit`) | anyone |
| `GET /api/events/:id`, `GET /api/meta` | anyone |
| `POST /api/events/:id/book` | signed in |
| `GET /api/me/library`, `/recommendations`; `PUT/DELETE /api/me/saved/:id`, `/attended/:id`; `PUT /api/me/interests` | signed in |
| `GET/POST /api/organizer/events`, `PUT/DELETE /api/organizer/events/:id`, feature and verification requests | organizer |
| `GET /api/admin/overview`, `PUT /api/admin/organizers/:id/verified`, `/events/:id/featured` | admin |

## Deploying to Azure

The `Dockerfile` builds one container for Azure App Service or Container Apps. Set:

- `MONGODB_URI`: MongoDB Atlas or Azure Cosmos DB for MongoDB
- `JWT_SECRET`: a long random string
- `ADMIN_EMAIL`, `ADMIN_PASSWORD` (12+ characters): creates the first admin
- `PORT`: 4000, and point the service at that port

Test accounts are never created in production.

## Not built yet

- Real payments: "Get tickets" reserves a ticket without charging
- Email and push notifications, social media integration, a mobile app
- Organizer premium subscriptions, advertising and the tourism data API
- Latvian and Russian cover the visitor pages; sign-in, organizer and admin screens are English

Maps use Leaflet with OpenStreetMap, which needs no API key (the deck names Google Maps);
"Directions" opens Google Maps.
