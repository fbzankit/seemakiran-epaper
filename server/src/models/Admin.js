import mongoose from 'mongoose';

const adminSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passHash: { type: String, required: true },
  tokenVersion: { type: Number, default: 0 }, // bump to log out all sessions
}, { timestamps: true });

export const Admin = mongoose.model('Admin', adminSchema);
