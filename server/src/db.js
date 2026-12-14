import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { config, dataDir } from './config.js';

mongoose.set('strictQuery', true);

let memoryServer;
let connecting;

/** Uses MONGODB_URI when set; otherwise runs a local mongod that stores data in server/.data/db. */
export async function connect() {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  let uri = config.mongoUri;
  if (!uri) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const dbPath = path.join(dataDir, 'db');
    fs.mkdirSync(dbPath, { recursive: true });
    console.log('No MONGODB_URI set: starting a local MongoDB (the first run downloads it, which can take a few minutes).');
    memoryServer = await MongoMemoryServer.create({ instance: { dbPath, storageEngine: 'wiredTiger' } });
    uri = memoryServer.getUri('flockr');
  }
  await mongoose.connect(uri);
  return mongoose.connection;
}

/** Cached connect for serverless (Vercel) so warm invocations reuse the pool. */
export function ensureConnected() {
  connecting ??= connect();
  return connecting;
}

export async function disconnect() {
  await mongoose.disconnect();
  connecting = undefined;
  await memoryServer?.stop({ doCleanup: false });
}
