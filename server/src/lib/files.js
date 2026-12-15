import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { HttpError } from './util.js';
import * as storage from './storage.js';

const rand = () => crypto.randomBytes(3).toString('hex');

/** Absolute local path of a stored key — only meaningful for the local driver. */
export const abs = (key) => storage.localPath(key);

/**
 * Validates a multer temp upload, counts its pages, then hands it to storage.
 * Returns { rel, size, pages } — `rel` is the storage key saved in Mongo.
 */
export async function storePdf(file, date) {
  if (!file) throw new HttpError(422, 'Please choose a PDF file.');
  const fh = await fs.open(file.path, 'r');
  const { buffer } = await fh.read(Buffer.alloc(1024), 0, 1024, 0);
  await fh.close();
  if (!buffer.toString('latin1').includes('%PDF-')) {
    await fs.rm(file.path, { force: true });
    throw new HttpError(422, 'This file is not a valid PDF.');
  }
  const { size } = await fs.stat(file.path);
  const pages = await countPagesOf(file.path); // read while the file is still local
  const rel = `${date.slice(0, 4)}/${date.slice(5, 7)}/seemakiran-${date}-${rand()}.pdf`;
  await storage.putFile(file.path, rel, 'application/pdf');
  return { rel, size, pages };
}

/** Saves the browser-rendered cover (data:image/jpeg;base64,...). */
export async function storeCover(dataUrl, pdfRel, date) {
  const m = /^data:image\/(jpeg|png|webp);base64,/.exec(dataUrl || '');
  if (!m) return '';
  const buf = Buffer.from(dataUrl.slice(m[0].length), 'base64');
  const sig = buf.subarray(0, 4).toString('hex');
  const ok = (m[1] === 'jpeg' && sig.startsWith('ffd8')) || (m[1] === 'png' && sig === '89504e47') || (m[1] === 'webp' && buf.subarray(8, 12).toString() === 'WEBP');
  if (!ok || buf.length > 8 * 1048576) return '';
  const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
  const rel = `${path.posix.dirname(pdfRel)}/cover-${date}-${rand()}.${ext}`;
  await storage.putBuffer(rel, buf, `image/${m[1]}`);
  return rel;
}

/** Saves per-page thumbnails sent as a JSON array of data URLs. */
export async function storeThumbs(json, pdfRel, date) {
  let list;
  try { list = JSON.parse(json || '[]'); } catch { return []; }
  if (!Array.isArray(list)) return [];
  const dir = path.posix.dirname(pdfRel), tag = rand();
  const pages = list.slice(0, 200);
  // Uploads are network round trips on R2 — run a few at once instead of 200 in series.
  return storage.mapLimit(pages, 8, async (item, i) => {
    const m = /^data:image\/jpeg;base64,/.exec(item || '');
    if (!m) return '';
    const buf = Buffer.from(item.slice(m[0].length), 'base64');
    if (buf.subarray(0, 2).toString('hex') !== 'ffd8' || buf.length > 2 * 1048576) return '';
    const rel = `${dir}/thumb-${date}-${tag}-p${i + 1}.jpg`;
    await storage.putBuffer(rel, buf, 'image/jpeg');
    return rel;
  });
}

export async function storeLogo(file) {
  const buf = await fs.readFile(file.path);
  const sig = buf.subarray(0, 4).toString('hex');
  const ext = sig.startsWith('ffd8') ? 'jpg' : sig === '89504e47' ? 'png' : buf.subarray(8, 12).toString() === 'WEBP' ? 'webp' : null;
  if (!ext) { await fs.rm(file.path, { force: true }); throw new HttpError(422, 'Logo must be a PNG, JPG or WEBP image.'); }
  const rel = `logo-${rand()}.${ext}`;
  await storage.putFile(file.path, rel);
  return rel;
}

export const removeFiles = (...rels) => storage.remove(rels);

/** Page count without a PDF library: largest /Count in the page tree. */
export function countPagesOf(absPath) {
  return new Promise((resolve) => {
    let max = 0, tail = '';
    const s = createReadStream(absPath, { encoding: 'latin1', highWaterMark: 1 << 20 });
    s.on('data', (chunk) => {
      const text = tail + chunk;
      for (const m of text.matchAll(/\/Count\s+(\d+)/g)) max = Math.max(max, Number(m[1]));
      tail = text.slice(-32);
    });
    s.on('end', () => resolve(max));
    s.on('error', () => resolve(0));
  });
}
