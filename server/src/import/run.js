// `npm run import` refreshes events right away (stop the app first when using the local database).
import { connect, disconnect } from '../db.js';
import { importEvents } from './liveriga.js';

await connect();
try {
  await importEvents();
} finally {
  await disconnect();
}
