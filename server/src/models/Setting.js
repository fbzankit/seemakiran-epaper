import mongoose from 'mongoose';

// One document holds all site settings.
const settingSchema = new mongoose.Schema({
  key: { type: String, default: 'site', unique: true },
  siteNameHi: { type: String, default: 'सीमा किरण' },
  siteNameEn: { type: String, default: 'Seema Kiran' },
  tagline: { type: String, default: 'हमेशा एक कदम आगे' },
  logoPath: { type: String, default: '' },
  phone: { type: String, default: '+91 98765 43210' },
  whatsapp: { type: String, default: '' },
  contactEmail: { type: String, default: '' },
  address: { type: String, default: '' },
  facebookUrl: { type: String, default: 'https://www.facebook.com/dainikseemakiran/' },
  instagramUrl: { type: String, default: '' },
  youtubeUrl: { type: String, default: '' },
  archiveDays: { type: Number, default: 15, min: 7, max: 31 },
  smtpHost: { type: String, default: '' },
  smtpPort: { type: Number, default: 587 },
  smtpSecure: { type: String, enum: ['tls', 'ssl', 'none'], default: 'tls' },
  smtpUser: { type: String, default: '' },
  smtpPass: { type: String, default: '' },
  mailFrom: { type: String, default: '' },
}, { timestamps: true });

export const Setting = mongoose.model('Setting', settingSchema);

export const PRIVATE_FIELDS = ['smtpHost', 'smtpPort', 'smtpSecure', 'smtpUser', 'smtpPass', 'mailFrom', 'key', '_id', '__v', 'createdAt', 'updatedAt'];

export async function getSettings() {
  return (await Setting.findOne({ key: 'site' })) || Setting.create({ key: 'site' });
}
