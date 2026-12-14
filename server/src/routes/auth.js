import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import { publicUser, requireAuth, signToken } from '../auth.js';
import { User } from '../models.js';
import { HttpError, httpUrl, str } from '../util.js';

const router = Router();
const limiter = rateLimit({ windowMs: 15 * 60_000, limit: 50, standardHeaders: 'draft-7', legacyHeaders: false });

router.post('/register', limiter, async (req, res) => {
  const name = str(req.body.name);
  const email = str(req.body.email).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (!name) throw new HttpError(400, 'Name is required');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Enter a valid email');
  if (password.length < 8 || password.length > 72) throw new HttpError(400, 'Password must be 8 to 72 characters');
  if (await User.exists({ email })) throw new HttpError(409, 'That email is already registered');

  const isOrganizer = req.body.accountType === 'organizer';
  const organizerName = str(req.body.organizerName);
  if (isOrganizer && !organizerName) throw new HttpError(400, 'Organization name is required');

  const user = await User.create({
    name,
    email,
    passwordHash: await bcrypt.hash(password, 12),
    role: isOrganizer ? 'organizer' : 'user',
    organizer: isOrganizer ? { name: organizerName, website: httpUrl(req.body.website, 'Website') } : undefined,
  });
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

router.post('/login', limiter, async (req, res) => {
  const user = await User.findOne({ email: str(req.body.email).toLowerCase() });
  const ok = user && (await bcrypt.compare(String(req.body.password ?? ''), user.passwordHash));
  if (!ok) throw new HttpError(401, 'Wrong email or password');
  res.json({ token: signToken(user), user: publicUser(user) });
});

router.get('/me', requireAuth(), (req, res) => res.json({ user: publicUser(req.user) }));

export default router;
