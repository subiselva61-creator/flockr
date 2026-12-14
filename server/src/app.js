import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import { config } from './config.js';
import admin from './routes/admin.js';
import auth from './routes/auth.js';
import events from './routes/events.js';
import me from './routes/me.js';
import organizer from './routes/organizer.js';

export function createApp() {
  const app = express();
  if (config.production) app.set('trust proxy', 1); // behind Azure / Vercel
  app.use(
    helmet({
      contentSecurityPolicy: { directives: { imgSrc: ["'self'", 'data:', 'https:'] } },
      // OpenStreetMap's tile servers require a referrer.
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );
  app.use(express.json({ limit: '50kb' }));
  app.use((req, _res, next) => {
    req.body ??= {};
    next();
  });

  app.use('/api/auth', auth);
  app.use('/api/me', me);
  app.use('/api/organizer', organizer);
  app.use('/api/admin', admin);
  app.use('/api', events);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

  // In production the same server serves the built React app.
  if (fs.existsSync(config.clientDist)) {
    app.use(express.static(config.clientDist));
    app.get('/{*path}', (_req, res) => res.sendFile(path.join(config.clientDist, 'index.html')));
  }

  app.use((err, _req, res, _next) => {
    const status = err.status || (err.name === 'ValidationError' ? 400 : 500);
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Something went wrong' : err.message });
  });
  return app;
}
