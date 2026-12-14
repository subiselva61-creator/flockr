import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { User } from './models.js';
import { HttpError } from './util.js';

export const signToken = (user) => jwt.sign({ sub: String(user._id) }, config.jwtSecret, { expiresIn: '7d' });

async function userFromRequest(req) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) return null;
  try {
    return await User.findById(jwt.verify(token, config.jwtSecret).sub);
  } catch {
    return null;
  }
}

export async function optionalAuth(req, _res, next) {
  req.user = await userFromRequest(req);
  next();
}

/** requireAuth() for any signed-in user, requireAuth('admin') to restrict by role. */
export const requireAuth = (...roles) => async (req, _res, next) => {
  req.user = await userFromRequest(req);
  if (!req.user) throw new HttpError(401, 'Please sign in');
  if (roles.length && !roles.includes(req.user.role)) throw new HttpError(403, 'Not allowed');
  next();
};

export const publicUser = (u) => ({
  id: String(u._id),
  name: u.name,
  email: u.email,
  role: u.role,
  interests: u.interests,
  saved: u.saved.map(String),
  attended: u.attended.map(String),
  organizer: u.role === 'user' ? null : u.organizer,
});
