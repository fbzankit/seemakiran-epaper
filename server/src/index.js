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
import { pageHead, robotsTxt, sitemapXml, analyticsNoscript } from './lib/seo.js';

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

app.get('/robots.txt', robotsTxt);
app.get('/sitemap.xml', sitemapXml);

// React build + share-friendly meta tags for Google and WhatsApp/Facebook previews.
const indexFile = path.join(config.clientDist, 'index.html');
if (fs.existsSync(indexFile)) {
  app.use(express.static(config.clientDist, { index: false, maxAge: '7d', setHeaders: (res, p) => { if (p.includes(`${path.sep}assets${path.sep}`)) res.set('Cache-Control', 'public, max-age=31536000, immutable'); } }));
  app.get(/^(?!\/(api|uploads)\/).*/, async (req, res, next) => {
    try {
      const template = await fs.promises.readFile(indexFile, 'utf8'); // re-read so a new build needs no restart
      const { status, head } = await pageHead(req);
      const html = template.replace(/<title>.*?<\/title>/s, () => head).replace('<body>', () => `<body>${analyticsNoscript()}`);
      res.status(status).set('Cache-Control', 'no-cache').type('html').send(html);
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
