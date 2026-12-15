import { config } from '../config.js';

export const HI_MONTHS = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];

/** Today's date (YYYY-MM-DD) in the newspaper's time zone. */
export function today(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: config.timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

export function isValidDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function hiDate(s) {
  const [y, m, d] = s.split('-').map(Number);
  return `${d} ${HI_MONTHS[m - 1]} ${y}`;
}

export const digits = (s) => String(s || '').replace(/\D+/g, '');

export function waNumber(settings) {
  let n = digits(settings.whatsapp || settings.phone);
  if (n.length === 10) n = '91' + n;
  return n;
}

export function telNumber(settings) {
  let p = String(settings.phone || '').replace(/[^\d+]/g, '');
  if (digits(p).length === 10) p = '+91' + p;
  return p;
}

export function publicUrl(req) {
  return config.publicUrl || `${req.protocol}://${req.get('host')}`;
}

export const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Wrap async route handlers so errors reach the error middleware (Express 5 does this too). */
export const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
