import { createApp } from './app.js';
import { config } from './config.js';
import { connect, disconnect } from './db.js';
import { scheduleImports } from './import/liveriga.js';
import { User } from './models.js';
import { ensureAdmin, seed } from './seed.js';

await connect();
// An exact lookup: estimatedDocumentCount() can report 0 after an unclean shutdown.
if (!config.production && !(await User.exists({}))) {
  await seed({ events: false });
  console.log('Created the local test accounts.');
}
await ensureAdmin();

const app = createApp();

// Vercel imports this module as a serverless function — do not call listen() there.
if (!process.env.VERCEL) {
  const server = app.listen(config.port, () => console.log(`Flockr API on http://localhost:${config.port}`));
  if (process.env.IMPORT_EVENTS !== 'off') scheduleImports();
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, async () => {
      server.close();
      await disconnect();
      process.exit(0);
    });
  }
}

export default app;
