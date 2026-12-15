import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { config } from './config.js';
import { connectDb } from './db.js';
import publicRoutes from './routes/public.js';
import authRoutes from './routes/auth.js';
import adminRoutes from './routes/admin.js';
import { getSettings } from './models/Setting.js';
import { Edition } from './models/Edition.js';
import { escapeHtml, hiDate, publicUrl } from './lib/util.js';
import { fileUrl } from './lib/serialize.js';

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' }, crossOriginEmbedderPolicy: false }));
app.use(compression());
// The web site is served from the same origin; CORS is for a mobile app or other front ends.
app.use('/api', cors({ origin: (origin, cb) => cb(null, !origin || config.corsOrigins.includes('*') || config.corsOrigins.includes(origin)) }));
app.use(express.json({ limit: '12mb' }));

// Kept mounted even on R2 so anything not yet migrated still resolves.
fs.mkdirSync(config.uploadDir, { recursive: true });
app.use('/uploads', express.static(config.uploadDir, { maxAge: '30d', immutable: true, index: false, dotfiles: 'deny' }));
console.log(config.storageDriver === 'r2' ? `Storage: Cloudflare R2 (${config.r2.bucket}) → ${config.r2.publicBaseUrl}` : `Storage: local disk (${config.uploadDir})`);

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', publicRoutes);
app.use('/api', (req, res) => res.status(404).json({ message: 'Not found' }));

// React build + share-friendly meta tags for WhatsApp/Facebook previews.
const indexFile = path.join(config.clientDist, 'index.html');
if (fs.existsSync(indexFile)) {
  app.use(express.static(config.clientDist, { index: false, maxAge: '7d', setHeaders: (res, p) => { if (p.includes(`${path.sep}assets${path.sep}`)) res.set('Cache-Control', 'public, max-age=31536000, immutable'); } }));
  app.get(/^(?!\/(api|uploads)\/).*/, async (req, res, next) => {
    try {
      const template = await fs.promises.readFile(indexFile, 'utf8'); // re-read so a new build needs no restart
      const s = await getSettings();
      let title = `${s.siteNameHi} ई-पेपर`, desc = `${s.siteNameHi} (${s.siteNameEn}) — ${s.tagline}। रोज़ का ई-पेपर ऑनलाइन पढ़ें और PDF डाउनलोड करें।`, image = '';
      const m = /^\/epaper\/(\d{4}-\d{2}-\d{2})/.exec(req.path);
      const e = m ? await Edition.findOne({ date: m[1], status: 'published' }) : await Edition.findOne({ status: 'published' }).sort({ date: -1 });
      if (m && e) { title = `${s.siteNameHi} ई-पेपर — ${hiDate(e.date)}`; desc = `${s.siteNameHi} का ${hiDate(e.date)} का ई-पेपर${e.title ? ' — ' + e.title : ''}। ऑनलाइन पढ़ें या PDF डाउनलोड करें।`; }
      // WhatsApp/Facebook need an absolute URL; fileUrl is already absolute on R2.
      if (e?.coverPath) { const u = fileUrl(e.coverPath); image = /^https?:\/\//i.test(u) ? u : publicUrl(req) + u; }
      const meta = `<title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(desc)}"><meta property="og:type" content="website"><meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(desc)}"><meta property="og:url" content="${escapeHtml(publicUrl(req) + req.originalUrl)}">${image ? `<meta property="og:image" content="${escapeHtml(image)}"><meta name="twitter:card" content="summary_large_image">` : ''}`;
      res.set('Cache-Control', 'no-cache').type('html').send(template.replace(/<title>.*?<\/title>/s, meta));
    } catch (err) { next(err); }
  });
} else {
  app.get('/', (req, res) => res.send('API is running. Build the client (npm run build) to serve the website.'));
}

// Errors → JSON
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  if (err instanceof multer.MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? `The file is larger than ${config.maxPdfMb} MB.` : err.message;
    return res.status(413).json({ message: msg });
  }
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ message: status >= 500 ? 'Server error. Please try again.' : err.message });
});

connectDb().then(() => {
  app.listen(config.port, () => console.log(`SeemaKiran e-paper running on http://localhost:${config.port}`));
}).catch((e) => { console.error('Could not connect to MongoDB:', e.message); process.exit(1); });
