import mongoose from 'mongoose';
import { uid } from '../utils/uid.js';
import { toJsonPlugin } from './plugins/toJsonPlugin.js';

const emailLogSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => uid('eml') },
    recipients: { type: [String], default: [] },
    subject: { type: String, required: true },
    templateKey: { type: String, default: 'SYSTEM_NOTIFICATION' },
    category: { type: String, default: 'STATUS' },
    priority: {
      type: String,
      enum: ['NORMAL', 'HIGH', 'CRITICAL'],
      default: 'NORMAL',
    },
    status: {
      type: String,
      enum: ['SENT', 'ETHEREAL_PREVIEW', 'FAILED', 'SKIPPED'],
      default: 'SENT',
    },
    provider: { type: String, default: 'AUTO_FREE' },
    messageId: { type: String, default: '' },
    previewUrl: { type: String, default: '' },
    error: { type: String, default: '' },
    sentByUserId: { type: String, default: 'system' },
    sentByName: { type: String, default: 'STACKYR OS' },
    metadataSummary: { type: String, default: '' },
    createdAt: { type: String, default: () => new Date().toISOString(), index: true },
  },
  { timestamps: false }
);

emailLogSchema.plugin(toJsonPlugin);

export const EmailLog = mongoose.model('EmailLog', emailLogSchema);
