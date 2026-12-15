import mongoose from 'mongoose';

const editionSchema = new mongoose.Schema({
  date: { type: String, required: true, unique: true, match: /^\d{4}-\d{2}-\d{2}$/ }, // YYYY-MM-DD
  title: { type: String, default: '', maxlength: 255 },
  pdfPath: { type: String, required: true },     // relative to upload dir
  coverPath: { type: String, default: '' },
  thumbPaths: { type: [String], default: [] }, // small JPEG per page
  pages: { type: Number, default: 0 },
  fileSize: { type: Number, default: 0 },
  status: { type: String, enum: ['published', 'draft'], default: 'published', index: true },
  views: { type: Number, default: 0 },
  downloads: { type: Number, default: 0 },
}, { timestamps: true });

editionSchema.index({ status: 1, date: -1 });

export const Edition = mongoose.model('Edition', editionSchema);
