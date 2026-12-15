/**
 * Copies everything already in server/uploads to Cloudflare R2, keeping the same keys,
 * so existing editions keep their URLs after the switch.
 *
 *   node src/scripts/migrate-to-r2.js            # upload anything missing on R2
 *   node src/scripts/migrate-to-r2.js --force    # re-upload even if it already exists
 *   node src/scripts/migrate-to-r2.js --delete   # remove the local copy after a verified upload
 *
 * Safe to run repeatedly. Database rows are never touched.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config.js';
import * as storage from '../lib/storage.js';

const force = process.argv.includes('--force');
const dropLocal = process.argv.includes('--delete');

if (storage.driver !== 'r2') {
  console.error('R2 is not configured — fill in R2_* in server/.env first.');
  process.exit(1);
}

async function walk(dir, base = '') {
  const out = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const key = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...await walk(path.join(dir, entry.name), key));
    else out.push(key);
  }
  return out;
}

const keys = await walk(config.uploadDir);
console.log(`${keys.length} file(s) in ${config.uploadDir} → r2://${config.r2.bucket}${config.r2.prefix ? '/' + config.r2.prefix : ''}`);

let done = 0, skipped = 0, failed = 0;
await storage.mapLimit(keys, 6, async (key) => {
  try {
    if (!force && await storage.exists(key)) { skipped++; return; }
    await storage.putBuffer(key, await fs.readFile(storage.localPath(key)));
    if (dropLocal) await fs.rm(storage.localPath(key), { force: true });
    done++;
    if (done % 25 === 0) console.log(`  uploaded ${done}…`);
  } catch (e) {
    failed++;
    console.error(`  FAILED ${key}: ${e.message}`);
  }
});

console.log(`Uploaded ${done}, already there ${skipped}, failed ${failed}.`);
if (dropLocal && !failed) console.log('Local copies deleted.');
process.exit(failed ? 1 : 0);
