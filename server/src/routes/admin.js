import { Router } from 'express';
import multer from 'multer';
import os from 'node:os';
import { config } from '../config.js';
import { requireAdmin } from '../middleware/auth.js';
import { Edition } from '../models/Edition.js';
import { Message } from '../models/Message.js';
import { getSettings } from '../models/Setting.js';
import { edition, adminSettings } from '../lib/serialize.js';
import { storePdf, storeCover, storeThumbs, removeFiles, storeLogo } from '../lib/files.js';
import { sendMail } from '../lib/mailer.js';
import { isValidDate, today, HttpError, hiDate } from '../lib/util.js';

const r = Router();
r.use(requireAdmin);

const upload = multer({
  dest: os.tmpdir(),
  limits: { fileSize: config.maxPdfMb * 1048576, fieldSize: 40 * 1048576, files: 1 },
});

/* ------------------------------------------------------------ dashboard */
r.get('/stats', async (req, res) => {
  const [agg] = await Edition.aggregate([{ $group: { _id: null, n: { $sum: 1 }, views: { $sum: '$views' }, downloads: { $sum: '$downloads' }, size: { $sum: '$fileSize' } } }]);
  res.json({
    editions: agg?.n || 0, views: agg?.views || 0, downloads: agg?.downloads || 0, storage: agg?.size || 0,
    unread: await Message.countDocuments({ read: false }),
    todayLive: !!(await Edition.exists({ date: today(), status: 'published' })),
    today: today(), maxPdfMb: config.maxPdfMb, storage: config.storageDriver,
  });
});

/* ------------------------------------------------------------ editions */
r.get('/editions', async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1), per = 20;
  const q = {};
  const s = String(req.query.q || '').trim();
  if (/^\d{4}(-\d{2}){0,2}$/.test(s)) q.date = { $regex: '^' + s };
  else if (s) q.title = { $regex: s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
  const [items, total] = await Promise.all([Edition.find(q).sort({ date: -1 }).skip((page - 1) * per).limit(per), Edition.countDocuments(q)]);
  res.json({ items: items.map((e) => edition(e, true)), total, page, pages: Math.ceil(total / per) });
});

r.get('/editions/:id', async (req, res) => {
  const e = await Edition.findById(req.params.id);
  if (!e) throw new HttpError(404, 'E-paper not found.');
  res.json(edition(e, true));
});

/** New upload: multipart with pdf, date, title, status, replace, pages, cover (data URL). */
r.post('/editions', upload.single('pdf'), async (req, res) => {
  const b = req.body || {};
  const date = String(b.date || '');
  try {
    if (!isValidDate(date)) throw new HttpError(422, 'Please choose a valid edition date.');
    const existing = await Edition.findOne({ date });
    if (existing && b.replace !== 'true' && b.replace !== '1') throw new HttpError(409, `A paper for ${date} already exists. Tick "Replace" to overwrite it, or edit it from the list.`);
    const { rel, size, pages: counted } = await storePdf(req.file, date);
    const pages = Number(b.pages) || counted;
    const cover = await storeCover(b.cover, rel, date);
    const thumbs = await storeThumbs(b.thumbs, rel, date);
    const status = b.status === 'draft' ? 'draft' : 'published';
    const title = String(b.title || '').trim().slice(0, 255);
    let e;
    if (existing) {
      const old = [existing.pdfPath, existing.coverPath, ...existing.thumbPaths];
      Object.assign(existing, { pdfPath: rel, coverPath: cover, thumbPaths: thumbs, pages, fileSize: size, status, title: title || existing.title });
      e = await existing.save();
      await removeFiles(...old);
    } else {
      e = await Edition.create({ date, title, pdfPath: rel, coverPath: cover, thumbPaths: thumbs, pages, fileSize: size, status });
    }
    res.status(201).json({ message: `E-paper for ${hiDate(date)} uploaded${status === 'published' ? ' and is now live.' : ' as draft.'}`, edition: edition(e, true) });
  } finally {
    // multer temp file (already moved on success)
    if (req.file) await import('node:fs/promises').then((fs) => fs.rm(req.file.path, { force: true }));
  }
});

/** Edit: JSON or multipart (optional new pdf / cover). */
r.patch('/editions/:id', upload.single('pdf'), async (req, res) => {
  const e = await Edition.findById(req.params.id);
  if (!e) throw new HttpError(404, 'E-paper not found.');
  const b = req.body || {};
  if (b.date !== undefined) {
    if (!isValidDate(b.date)) throw new HttpError(422, 'Invalid date.');
    const clash = await Edition.findOne({ date: b.date, _id: { $ne: e._id } });
    if (clash) throw new HttpError(409, `Another e-paper already uses ${b.date}.`);
    e.date = b.date;
  }
  if (b.title !== undefined) e.title = String(b.title).trim().slice(0, 255);
  if (b.status !== undefined) e.status = b.status === 'draft' ? 'draft' : 'published';
  const toRemove = [];
  if (req.file) {
    const { rel, size, pages } = await storePdf(req.file, e.date);
    toRemove.push(e.pdfPath, e.coverPath, ...e.thumbPaths);
    e.pdfPath = rel; e.fileSize = size;
    e.pages = Number(b.pages) || pages;
    e.coverPath = await storeCover(b.cover, rel, e.date);
    e.thumbPaths = await storeThumbs(b.thumbs, rel, e.date);
  } else {
    if (b.cover) {
      const c = await storeCover(b.cover, e.pdfPath, e.date);
      if (c) { toRemove.push(e.coverPath); e.coverPath = c; }
    }
    if (b.thumbs) {
      const th = await storeThumbs(b.thumbs, e.pdfPath, e.date);
      if (th.length) { toRemove.push(...e.thumbPaths); e.thumbPaths = th; }
    }
    if (Number(b.pages)) e.pages = Number(b.pages);
  }
  await e.save();
  await removeFiles(...toRemove);
  res.json({ message: `Saved ${e.date}.`, edition: edition(e, true) });
});

r.delete('/editions/:id', async (req, res) => {
  const e = await Edition.findByIdAndDelete(req.params.id);
  if (!e) throw new HttpError(404, 'E-paper not found.');
  await removeFiles(e.pdfPath, e.coverPath, ...e.thumbPaths);
  res.json({ message: `Deleted the e-paper of ${e.date}.` });
});

/* ------------------------------------------------------------ messages */
r.get('/messages', async (req, res) => {
  const items = await Message.find().sort({ createdAt: -1 }).limit(300);
  res.json({ items });
});
r.patch('/messages/:id', async (req, res) => {
  const m = await Message.findByIdAndUpdate(req.params.id, { read: !!req.body?.read }, { new: true });
  if (!m) throw new HttpError(404, 'Message not found.');
  res.json(m);
});
r.post('/messages/read-all', async (req, res) => {
  await Message.updateMany({ read: false }, { read: true });
  res.json({ ok: true });
});
r.delete('/messages/:id', async (req, res) => {
  await Message.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
});

/* ------------------------------------------------------------ settings */
const EDITABLE = ['siteNameHi', 'siteNameEn', 'tagline', 'phone', 'whatsapp', 'contactEmail', 'address', 'facebookUrl', 'instagramUrl', 'youtubeUrl', 'archiveDays', 'smtpHost', 'smtpPort', 'smtpSecure', 'smtpUser', 'smtpPass', 'mailFrom'];
const URLS = ['facebookUrl', 'instagramUrl', 'youtubeUrl'];

r.get('/settings', async (req, res) => res.json(adminSettings(await getSettings())));

r.put('/settings', async (req, res) => {
  const s = await getSettings();
  for (const k of EDITABLE) {
    if (req.body?.[k] === undefined) continue;
    let v = typeof req.body[k] === 'string' ? req.body[k].trim().slice(0, 1000) : req.body[k];
    if (k === 'smtpPass' && v === '') continue; // keep the saved password
    if (URLS.includes(k) && v && !/^https?:\/\//i.test(v)) v = 'https://' + v;
    if (k === 'archiveDays') v = Math.max(7, Math.min(31, Number(v) || 15));
    if (k === 'smtpPort') v = Number(v) || 587;
    s[k] = v;
  }
  await s.save();
  res.json({ message: 'Settings saved.', settings: adminSettings(s) });
});

r.post('/settings/logo', multer({ dest: os.tmpdir(), limits: { fileSize: 2 * 1048576 } }).single('logo'), async (req, res) => {
  const s = await getSettings();
  const old = s.logoPath;
  if (req.file) s.logoPath = await storeLogo(req.file);
  else if (req.body?.remove) s.logoPath = '';
  else throw new HttpError(422, 'Choose an image.');
  await s.save();
  if (old && old !== s.logoPath) await removeFiles(old);
  res.json({ message: s.logoPath ? 'Logo updated.' : 'Logo removed.', settings: adminSettings(s) });
});

r.post('/settings/test-email', async (req, res) => {
  const s = await getSettings();
  if (!s.contactEmail) throw new HttpError(422, 'Set the contact email first.');
  try {
    await sendMail(s, { to: s.contactEmail, subject: 'Test email from your e-paper website', html: '<p>✅ Email is working. Contact-form messages will arrive at this address.</p>' });
  } catch (e) { throw new HttpError(502, 'Email failed: ' + e.message); }
  res.json({ message: `Test email sent to ${s.contactEmail}. Check the inbox (and spam folder).` });
});

export default r;
