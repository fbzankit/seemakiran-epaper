import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema({
  name: { type: String, required: true, maxlength: 120 },
  phone: { type: String, required: true, maxlength: 20 },
  email: { type: String, default: '', maxlength: 190 },
  subject: { type: String, default: '', maxlength: 200 },
  message: { type: String, required: true, maxlength: 3000 },
  ip: { type: String, default: '' },
  mailed: { type: Boolean, default: false },
  read: { type: Boolean, default: false, index: true },
}, { timestamps: true });

export const Message = mongoose.model('Message', messageSchema);
