import { PRIVATE_FIELDS } from '../models/Setting.js';
import { waNumber, telNumber } from './util.js';
import { url } from './storage.js';

/** '/uploads/<key>' on local disk, or the absolute R2/CDN URL. */
export const fileUrl = url;

export function edition(e, admin = false) {
  const o = {
    id: String(e._id),
    date: e.date,
    title: e.title,
    pages: e.pages,
    fileSize: e.fileSize,
    pdfUrl: fileUrl(e.pdfPath),
    coverUrl: fileUrl(e.coverPath),
    thumbs: (e.thumbPaths || []).map(fileUrl),
    downloadUrl: `/api/editions/${e.date}/download`,
  };
  if (admin) Object.assign(o, { status: e.status, views: e.views, downloads: e.downloads, createdAt: e.createdAt, updatedAt: e.updatedAt });
  return o;
}

export function publicSettings(s) {
  const o = s.toObject();
  for (const k of PRIVATE_FIELDS) delete o[k];
  o.logoUrl = fileUrl(s.logoPath);
  delete o.logoPath;
  o.whatsappNumber = waNumber(s);
  o.telNumber = telNumber(s);
  return o;
}

export function adminSettings(s) {
  const o = publicSettings(s);
  Object.assign(o, { smtpHost: s.smtpHost, smtpPort: s.smtpPort, smtpSecure: s.smtpSecure, smtpUser: s.smtpUser, mailFrom: s.mailFrom, smtpPassSet: !!s.smtpPass });
  return o;
}
