import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { Edition } from '../models/Edition.js';
import { Message } from '../models/Message.js';
import { getSettings } from '../models/Setting.js';
import { edition, publicSettings } from '../lib/serialize.js';
import { isValidDate, today, hiDate, escapeHtml, digits, HttpError } from '../lib/util.js';
import { sendMail } from '../lib/mailer.js';
import { abs } from '../lib/files.js';
import { signedDownloadUrl } from '../lib/storage.js';

const r = Router();
const PUB = { status: 'published' };

r.get('/settings', async (req, res) => {
  res.set('Cache-Control', 'public, max-age=60');
  res.json(publicSettings(await getSettings()));
});

/** Home page data in one request: latest edition, previous one, date strip, months. */
r.get('/home', async (req, res) => {
  const s = await getSettings();
  const days = Math.max(7, Math.min(31, s.archiveDays || 15));
  const from = today(-(days - 1)), to = today();
  const [latest, available, months, total] = await Promise.all([
    Edition.findOne(PUB).sort({ date: -1 }),
    Edition.find({ ...PUB, date: { $gte: from, $lte: to } }).distinct('date'),
    Edition.aggregate([{ $match: PUB }, { $group: { _id: { $substr: ['$date', 0, 7] }, n: { $sum: 1 } } }, { $sort: { _id: -1 } }, { $limit: 12 }]),
    Edition.countDocuments(PUB),
  ]);
  const prev = latest ? await Edition.findOne({ ...PUB, date: { $lt: latest.date } }).sort({ date: -1 }) : null;
  res.set('Cache-Control', 'public, max-age=30');
  res.json({
    today: to, days, available, total,
    latest: latest && edition(latest),
    prev: prev && edition(prev),
    months: months.map((m) => ({ month: m._id, count: m.n })),
  });
});

/** Archive list: ?month=YYYY-MM&offset=0&limit=24 */
r.get('/editions', async (req, res) => {
  const limit = Math.min(60, Math.max(1, Number(req.query.limit) || 24));
  const offset = Math.max(0, Number(req.query.offset) || 0);
  const q = { ...PUB };
  if (/^\d{4}-\d{2}$/.test(req.query.month || '')) q.date = { $regex: '^' + req.query.month };
  const rows = await Edition.find(q).sort({ date: -1 }).skip(offset).limit(limit + 1);
  res.set('Cache-Control', 'public, max-age=60');
  res.json({ items: rows.slice(0, limit).map((e) => edition(e)), hasMore: rows.length > limit, next: offset + limit });
});

/** All published dates (for the reader's date picker). */
r.get('/editions/dates', async (req, res) => {
  const dates = await Edition.find(PUB).sort({ date: -1 }).limit(1000).distinct('date');
  res.json({ dates: dates.sort().reverse() });
});

r.get('/editions/latest', async (req, res) => {
  const e = await Edition.findOne(PUB).sort({ date: -1 });
  if (!e) throw new HttpError(404, 'No edition yet.');
  res.json(edition(e));
});

r.get('/editions/:date', async (req, res) => {
  const { date } = req.params;
  if (!isValidDate(date)) throw new HttpError(400, 'Invalid date.');
  const e = await Edition.findOneAndUpdate({ ...PUB, date }, { $inc: { views: req.query.count === '0' ? 0 : 1 } }, { new: true });
  if (!e) {
    const near = (await Edition.findOne({ ...PUB, date: { $lt: date } }).sort({ date: -1 })) || (await Edition.findOne({ ...PUB, date: { $gt: date } }).sort({ date: 1 }));
    return res.status(404).json({ message: 'Edition not found.', nearest: near && edition(near) });
  }
  const [prev, next] = await Promise.all([
    Edition.findOne({ ...PUB, date: { $lt: date } }).sort({ date: -1 }).select('date'),
    Edition.findOne({ ...PUB, date: { $gt: date } }).sort({ date: 1 }).select('date'),
  ]);
  res.json({ ...edition(e), prevDate: prev?.date || null, nextDate: next?.date || null });
});

r.get('/editions/:date/download', async (req, res) => {
  const { date } = req.params;
  if (!isValidDate(date)) throw new HttpError(400, 'Invalid date.');
  const e = await Edition.findOneAndUpdate({ ...PUB, date }, { $inc: { downloads: 1 } });
  if (!e) throw new HttpError(404, 'Edition not found.');
  const filename = `SeemaKiran-${date}.pdf`;
  // On R2 the bytes never touch this server: hand the browser a short-lived signed
  // URL that carries the "save as" filename.
  const signed = await signedDownloadUrl(e.pdfPath, filename);
  if (signed) return res.redirect(302, signed);
  res.download(abs(e.pdfPath), filename, { maxAge: '1d' });
});

const contactLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false, message: { message: 'बहुत अधिक संदेश। कृपया कुछ देर बाद प्रयास करें।' } });

r.post('/contact', contactLimiter, async (req, res) => {
  const b = req.body || {};
  if (b.website) return res.json({ ok: true, message: 'धन्यवाद!' }); // honeypot
  const name = String(b.name || '').trim().slice(0, 120);
  const phone = String(b.phone || '').trim();
  const email = String(b.email || '').trim().slice(0, 190);
  const subject = String(b.subject || 'सामान्य जानकारी').trim().slice(0, 200);
  const message = String(b.message || '').trim().slice(0, 3000);
  if (name.length < 2) throw new HttpError(422, 'कृपया अपना नाम लिखें।');
  if (!/^[0-9+\-\s]{10,20}$/.test(phone)) throw new HttpError(422, 'कृपया सही मोबाइल नंबर लिखें।');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(422, 'ईमेल सही नहीं है।');
  if (message.length < 5) throw new HttpError(422, 'कृपया अपना संदेश लिखें।');

  const msg = await Message.create({ name, phone, email, subject, message, ip: req.ip });
  const s = await getSettings();
  if (s.contactEmail) {
    const rows = { 'नाम': name, 'मोबाइल': phone, 'ईमेल': email || '—', 'विषय': subject, 'समय': new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) };
    const wa = digits(phone).length === 10 ? '91' + digits(phone) : digits(phone);
    const html = `<div style="font-family:Arial,sans-serif;max-width:560px"><h2 style="color:#a3161a;margin:0 0 12px">नया संपर्क संदेश — ${escapeHtml(s.siteNameHi)}</h2>
<table cellpadding="8" style="border-collapse:collapse;width:100%;font-size:14px">${Object.entries(rows).map(([k, v]) => `<tr><td style="border-bottom:1px solid #eee;color:#666;width:110px">${k}</td><td style="border-bottom:1px solid #eee"><b>${escapeHtml(v)}</b></td></tr>`).join('')}</table>
<p style="white-space:pre-wrap;background:#faf6ef;padding:14px;border-radius:8px;font-size:15px;line-height:1.6">${escapeHtml(message)}</p>
<p style="font-size:13px"><a href="https://wa.me/${wa}">WhatsApp पर जवाब दें</a> · <a href="tel:${escapeHtml(phone.replace(/[^\d+]/g, ''))}">कॉल करें</a></p></div>`;
    // Don't make the visitor wait for SMTP.
    sendMail(s, { to: s.contactEmail, subject: `संपर्क: ${subject} — ${name}`, html, replyTo: email })
      .then(() => Message.updateOne({ _id: msg._id }, { mailed: true }))
      .catch((e) => console.error('Contact mail failed:', e.message));
  }
  res.json({ ok: true, message: `धन्यवाद ${name}! आपका संदेश हमें मिल गया है। हम जल्द संपर्क करेंगे।` });
});

const DESIGNER_EMAIL = 'ankit03992@gmail.com';
const designerContactLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false, message: { message: 'बहुत अधिक संदेश। कृपया कुछ देर बाद प्रयास करें।' } });

r.post('/designer-contact', designerContactLimiter, async (req, res) => {
  const b = req.body || {};
  if (b.website) return res.json({ ok: true, message: 'धन्यवाद!' }); // honeypot
  const name = String(b.name || '').trim().slice(0, 120);
  const email = String(b.email || '').trim().slice(0, 190);
  const phone = String(b.phone || '').trim().slice(0, 20);
  const message = String(b.message || '').trim().slice(0, 3000);
  if (name.length < 2) throw new HttpError(422, 'कृपया अपना नाम लिखें।');
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(422, 'कृपया सही ईमेल लिखें।');
  if (phone && !/^[0-9+\-\s]{7,20}$/.test(phone)) throw new HttpError(422, 'कृपया सही मोबाइल नंबर लिखें।');
  if (message.length < 5) throw new HttpError(422, 'कृपया अपना संदेश लिखें।');

  const s = await getSettings();
  const rows = { 'नाम': name, 'ईमेल': email, 'मोबाइल': phone || '—', 'साइट': s.siteNameHi || '', 'समय': new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) };
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px"><h2 style="color:#a3161a;margin:0 0 12px">नया संपर्क — Designed By लिंक (${escapeHtml(s.siteNameHi || '')})</h2>
<table cellpadding="8" style="border-collapse:collapse;width:100%;font-size:14px">${Object.entries(rows).map(([k, v]) => `<tr><td style="border-bottom:1px solid #eee;color:#666;width:110px">${k}</td><td style="border-bottom:1px solid #eee"><b>${escapeHtml(v)}</b></td></tr>`).join('')}</table>
<p style="white-space:pre-wrap;background:#faf6ef;padding:14px;border-radius:8px;font-size:15px;line-height:1.6">${escapeHtml(message)}</p></div>`;
  try {
    await sendMail(s, { to: DESIGNER_EMAIL, subject: `वेबसाइट पूछताछ — ${name}`, html, replyTo: email });
  } catch (e) {
    console.error('Designer contact mail failed:', e.message);
    throw new HttpError(502, 'संदेश भेजने में समस्या हुई। कृपया दोबारा प्रयास करें।');
  }
  res.json({ ok: true, message: `धन्यवाद ${name}! आपका संदेश भेज दिया गया है।` });
});

export default r;
export { hiDate };
