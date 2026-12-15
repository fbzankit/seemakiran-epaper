import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import { Admin } from '../models/Admin.js';
import { signToken, requireAdmin } from '../middleware/auth.js';
import { HttpError } from '../lib/util.js';

const r = Router();
const limiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many attempts. Please wait 10 minutes.' } });

/** Tells the admin app whether the first account still has to be created. */
r.get('/status', async (req, res) => {
  res.json({ needsSetup: (await Admin.countDocuments()) === 0 });
});

r.post('/setup', limiter, async (req, res) => {
  if (await Admin.countDocuments()) throw new HttpError(403, 'Admin account already exists. Please log in.');
  const username = String(req.body?.username || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!/^[a-z0-9_.-]{3,32}$/.test(username)) throw new HttpError(422, 'Username: 3–32 letters/numbers.');
  if (password.length < 8) throw new HttpError(422, 'Password must be at least 8 characters.');
  const admin = await Admin.create({ username, passHash: await bcrypt.hash(password, 12) });
  res.status(201).json({ token: signToken(admin), username: admin.username });
});

r.post('/login', limiter, async (req, res) => {
  const username = String(req.body?.username || '').trim().toLowerCase();
  const admin = await Admin.findOne({ username });
  if (!admin || !(await bcrypt.compare(String(req.body?.password || ''), admin.passHash))) throw new HttpError(401, 'Wrong username or password.');
  res.json({ token: signToken(admin), username: admin.username });
});

r.get('/me', requireAdmin, (req, res) => res.json({ username: req.admin.username }));

r.post('/password', requireAdmin, async (req, res) => {
  const { current, next } = req.body || {};
  if (!(await bcrypt.compare(String(current || ''), req.admin.passHash))) throw new HttpError(422, 'Current password is wrong.');
  if (String(next || '').length < 8) throw new HttpError(422, 'New password must be at least 8 characters.');
  req.admin.passHash = await bcrypt.hash(String(next), 12);
  req.admin.tokenVersion += 1; // log out other devices
  await req.admin.save();
  res.json({ message: 'Password changed.', token: signToken(req.admin) });
});

export default r;
