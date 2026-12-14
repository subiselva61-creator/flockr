import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const dataDir = path.join(here, '..', '.data');

const envFile = path.join(here, '..', '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const production = process.env.NODE_ENV === 'production';

function jwtSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (production) throw new Error('JWT_SECRET is required in production');
  // Local development: generate once and keep it, so restarts don't sign everyone out.
  const file = path.join(dataDir, 'jwt-secret');
  if (!fs.existsSync(file)) {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(file, crypto.randomBytes(48).toString('hex'));
  }
  return fs.readFileSync(file, 'utf8');
}

if (production && !process.env.MONGODB_URI) throw new Error('MONGODB_URI is required in production');

export const config = {
  production,
  // Hosts such as Azure set PORT; in development it may belong to the web server instead.
  port: Number(process.env.API_PORT || (production && process.env.PORT)) || 4000,
  mongoUri: process.env.MONGODB_URI || '',
  jwtSecret: jwtSecret(),
  commissionRate: 0.1,
  clientDist: path.join(here, '..', '..', 'client', 'dist'),
};
