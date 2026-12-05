import mongoose from 'mongoose';
import { uid } from '../utils/uid.js';
import { toJsonPlugin } from './plugins/toJsonPlugin.js';

const notificationSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => uid('ntf') },
    recipientRoles: { type: [String], default: ['FOUNDER'] },
    recipientUserIds: { type: [{ type: String, ref: 'User' }], default: [] },
    division: { type: String, enum: ['ALL', 'WEB', 'APPS'], default: 'ALL' },
    category: {
      type: String,
      enum: ['APPROVAL', 'COMPLETE', 'STATUS', 'CREATE', 'FINANCE', 'SECURITY'],
      default: 'STATUS',
    },
    type: { type: String, required: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    link: { type: String, default: '' },
    isRead: { type: Boolean, default: false },
    readByUserIds: { type: [{ type: String, ref: 'User' }], default: [] },
    dismissedByUserIds: { type: [{ type: String, ref: 'User' }], default: [] },
    createdAt: { type: String, default: () => new Date().toISOString(), index: true },
  },
  { timestamps: { createdAt: 'systemCreatedAt', updatedAt: true } }
);

notificationSchema.plugin(toJsonPlugin);

export const Notification = mongoose.model('Notification', notificationSchema);
