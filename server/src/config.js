import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const config = {
  port: Number(process.env.PORT || 5000),
  env: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/seemakiran_epaper',
  jwtSecret: process.env.JWT_SECRET || '',
  publicUrl: (process.env.PUBLIC_URL || '').replace(/\/$/, ''),
  corsOrigins: (process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
  timezone: process.env.TIMEZONE || 'Asia/Kolkata',
  maxPdfMb: Number(process.env.MAX_PDF_MB || 100),
  uploadDir: path.resolve(root, process.env.UPLOAD_DIR || './uploads'),
  clientDist: path.resolve(root, '../client/dist'),
  // Google Tag Manager container ID (GTM-XXXXXXX). Empty = no tracking.
  gtmContainerId: (process.env.GTM_CONTAINER_ID || '').trim().toUpperCase(),
  // Search Console "HTML tag" method: only the content="..." value.
  googleSiteVerification: (process.env.GOOGLE_SITE_VERIFICATION || '').trim(),
  r2: {
    accountId: (process.env.R2_ACCOUNT_ID || '').trim(),
    accessKeyId: (process.env.R2_ACCESS_KEY_ID || '').trim(),
    secretAccessKey: (process.env.R2_SECRET_ACCESS_KEY || '').trim(),
    bucket: (process.env.R2_BUCKET || '').trim(),
    // https://pub-xxxx.r2.dev  or  https://cdn.yoursite.com — where browsers read the files from
    publicBaseUrl: (process.env.R2_PUBLIC_BASE_URL || '').trim().replace(/\/$/, ''),
    // Optional folder inside the bucket, e.g. "epaper" → epaper/2026/12/file.pdf
    prefix: (process.env.R2_PREFIX || '').trim().replace(/^\/+|\/+$/g, ''),
  },
};

// S3 API endpoint for uploads/deletes/signing (never the public URL).
config.r2.endpoint = (process.env.R2_ENDPOINT || '').trim().replace(/\/$/, '')
  || (config.r2.accountId ? `https://${config.r2.accountId}.r2.cloudflarestorage.com` : '');

/** 'r2' once the bucket + keys are configured, otherwise the original local disk. */
config.storageDriver = (config.r2.bucket && config.r2.accessKeyId && config.r2.secretAccessKey && config.r2.endpoint) ? 'r2' : 'local';

if (config.storageDriver === 'r2' && !config.r2.publicBaseUrl) {
  console.error('R2 is configured but R2_PUBLIC_BASE_URL is missing — the website cannot build image/PDF links without it.');
  process.exit(1);
}

if (config.gtmContainerId && !/^GTM-[A-Z0-9]+$/.test(config.gtmContainerId)) {
  console.error('GTM_CONTAINER_ID should look like GTM-XXXXXXX — Google Tag Manager is off.');
  config.gtmContainerId = '';
}

if (!config.jwtSecret || config.jwtSecret.startsWith('change-me')) {
  if (config.env === 'production') {
    console.error('JWT_SECRET is missing in .env — refusing to start in production.');
    process.exit(1);
  }
  config.jwtSecret = 'dev-only-secret';
}
