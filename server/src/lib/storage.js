/**
 * File storage for PDFs, covers, page thumbnails and the logo.
 *
 * Two drivers, chosen in config.js from the environment:
 *   local — files under server/uploads, served by express.static at /uploads
 *   r2    — Cloudflare R2 (S3 compatible); browsers read them from R2_PUBLIC_BASE_URL
 *
 * Both drivers speak the same "key" language: a POSIX relative path such as
 * `2026/12/seemakiran-2026-12-15-ab12cd.pdf`. That is exactly what is stored in
 * Mongo (Edition.pdfPath, coverPath, thumbPaths, Setting.logoPath), so an existing
 * database keeps working after switching drivers — see scripts/migrate-to-r2.js.
 */
import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';

export const driver = config.storageDriver;
export const isRemote = driver === 'r2';

/** Absolute path of a key on local disk (still used for the local driver and migration). */
export const localPath = (key) => path.join(config.uploadDir, key);

export const contentTypeFor = (key) => ({
  pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
}[path.extname(key).slice(1).toLowerCase()] || 'application/octet-stream');

// Filenames carry a random tag, so an object at a given key never changes.
const CACHE_CONTROL = 'public, max-age=31536000, immutable';

/* --------------------------------------------------------------- R2 client */
let s3 = null, PutObjectCommand, GetObjectCommand, DeleteObjectsCommand, HeadObjectCommand, getSignedUrl;

if (isRemote) {
  const sdk = await import('@aws-sdk/client-s3');
  ({ PutObjectCommand, GetObjectCommand, DeleteObjectsCommand, HeadObjectCommand } = sdk);
  ({ getSignedUrl } = await import('@aws-sdk/s3-request-presigner'));
  s3 = new sdk.S3Client({
    region: 'auto',
    endpoint: config.r2.endpoint,
    credentials: { accessKeyId: config.r2.accessKeyId, secretAccessKey: config.r2.secretAccessKey },
  });
}

/** Key → object name inside the bucket (adds R2_PREFIX if set). */
const objectKey = (key) => (config.r2.prefix ? `${config.r2.prefix}/${key}` : key);

/* ------------------------------------------------------------------- write */

/** Stores a buffer at `key`. Returns the key. */
export async function putBuffer(key, body, contentType = contentTypeFor(key)) {
  if (!isRemote) {
    await fs.mkdir(path.dirname(localPath(key)), { recursive: true });
    await fs.writeFile(localPath(key), body);
    return key;
  }
  await s3.send(new PutObjectCommand({
    Bucket: config.r2.bucket, Key: objectKey(key), Body: body,
    ContentType: contentType, CacheControl: CACHE_CONTROL,
  }));
  return key;
}

/** Stores a file that is already on disk (a multer temp upload) at `key`, then deletes the source. */
export async function putFile(from, key, contentType = contentTypeFor(key)) {
  if (!isRemote) {
    await fs.mkdir(path.dirname(localPath(key)), { recursive: true });
    try {
      await fs.rename(from, localPath(key));
    } catch (e) {
      if (e.code !== 'EXDEV') throw e;
      await fs.copyFile(from, localPath(key));
      await fs.rm(from, { force: true });
    }
    return key;
  }
  // Streaming a file of unknown length needs ContentLength for a single PutObject.
  const { size } = await fs.stat(from);
  await s3.send(new PutObjectCommand({
    Bucket: config.r2.bucket, Key: objectKey(key), Body: createReadStream(from),
    ContentLength: size, ContentType: contentType, CacheControl: CACHE_CONTROL,
  }));
  await fs.rm(from, { force: true });
  return key;
}

/** Runs `fn` over items at most `limit` at a time — R2 uploads are network calls, not disk writes. */
export async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const n = i++;
      out[n] = await fn(items[n], n);
    }
  }));
  return out;
}

/* ------------------------------------------------------------------ delete */

export async function remove(keys) {
  const list = keys.filter(Boolean);
  if (!list.length) return;
  if (!isRemote) {
    await Promise.all(list.map((k) => fs.rm(localPath(k), { force: true })));
    return;
  }
  for (let i = 0; i < list.length; i += 1000) {
    await s3.send(new DeleteObjectsCommand({
      Bucket: config.r2.bucket,
      Delete: { Objects: list.slice(i, i + 1000).map((k) => ({ Key: objectKey(k) })), Quiet: true },
    }));
  }
}

/* -------------------------------------------------------------------- read */

/** Public URL a browser can load. Relative for local, absolute (CDN) for R2. */
export function url(key) {
  if (!key) return '';
  if (/^https?:\/\//i.test(key)) return key; // already absolute
  return isRemote ? `${config.r2.publicBaseUrl}/${objectKey(key)}` : `/uploads/${key}`;
}

/** Short-lived URL that makes the browser save the file as `filename`. R2 only. */
export async function signedDownloadUrl(key, filename, expiresIn = 300) {
  if (!isRemote) return null;
  return getSignedUrl(s3, new GetObjectCommand({
    Bucket: config.r2.bucket, Key: objectKey(key),
    ResponseContentType: 'application/pdf',
    ResponseContentDisposition: `attachment; filename="${filename.replace(/["\\]/g, '')}"`,
  }), { expiresIn });
}

export async function exists(key) {
  if (!isRemote) return fs.access(localPath(key)).then(() => true, () => false);
  try {
    await s3.send(new HeadObjectCommand({ Bucket: config.r2.bucket, Key: objectKey(key) }));
    return true;
  } catch { return false; }
}
