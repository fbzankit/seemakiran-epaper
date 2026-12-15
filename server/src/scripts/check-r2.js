/**
 * Verifies the R2 setup end to end: upload → public read → signed download → delete.
 * Run after filling in R2_* in server/.env:  node src/scripts/check-r2.js
 */
import { config } from '../config.js';
import * as storage from '../lib/storage.js';

if (storage.driver !== 'r2') {
  console.error('✗ R2 is not configured. Check R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_ACCOUNT_ID in server/.env.');
  process.exit(1);
}

const key = '_healthcheck/r2-check.txt';
const body = `ok ${new Date().toISOString()}`;
let failed = false;
const step = (ok, label, extra = '') => { if (!ok) failed = true; console.log(`${ok ? '✓' : '✗'} ${label}${extra ? ' — ' + extra : ''}`); };

console.log(`Bucket:     ${config.r2.bucket}`);
console.log(`Endpoint:   ${config.r2.endpoint}`);
console.log(`Public URL: ${config.r2.publicBaseUrl}${config.r2.prefix ? ' (prefix: ' + config.r2.prefix + ')' : ''}\n`);

try {
  await storage.putBuffer(key, body, 'text/plain');
  step(true, 'Upload (write credentials work)');
} catch (e) {
  step(false, 'Upload', e.message);
  console.log('\n  → Check the API token has "Object Read & Write" on this bucket, and that R2_ACCOUNT_ID is right.');
  process.exit(1);
}

const publicUrl = storage.url(key);
try {
  const res = await fetch(publicUrl);
  const text = await res.text();
  step(res.ok && text === body, `Public read ${publicUrl}`, res.ok ? '' : `HTTP ${res.status}`);
  if (!res.ok) console.log('  → The bucket is not publicly readable, or R2_PUBLIC_BASE_URL is wrong. Enable r2.dev or attach a custom domain.');
} catch (e) {
  step(false, `Public read ${publicUrl}`, e.message);
}

try {
  const signed = await storage.signedDownloadUrl(key, 'test.pdf');
  const res = await fetch(signed);
  step(res.ok, 'Signed download URL (used by the Download button)', res.ok ? '' : `HTTP ${res.status}`);
} catch (e) {
  step(false, 'Signed download URL', e.message);
}

try {
  await storage.remove([key]);
  step(true, 'Delete (cleanup of replaced editions works)');
} catch (e) {
  step(false, 'Delete', e.message);
}

console.log(failed ? '\nSome checks failed — see the hints above.' : '\nAll good. R2 is ready.');
process.exit(failed ? 1 : 0);
