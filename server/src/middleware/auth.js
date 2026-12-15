import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { Admin } from '../models/Admin.js';

export function signToken(admin) {
  return jwt.sign({ sub: String(admin._id), v: admin.tokenVersion }, config.jwtSecret, { expiresIn: '30d' });
}

/** Bearer-token auth — the same token works for the web admin and a future mobile app. */
export async function requireAdmin(req, res, next) {
  const h = req.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Login required.' });
  try {
    const p = jwt.verify(token, config.jwtSecret);
    const admin = await Admin.findById(p.sub);
    if (!admin || admin.tokenVersion !== p.v) return res.status(401).json({ message: 'Session expired. Please log in again.' });
    req.admin = admin;
    next();
  } catch {
    res.status(401).json({ message: 'Session expired. Please log in again.' });
  }
}
