import mongoose from 'mongoose';
import { uid } from '../utils/uid.js';
import { toJsonPlugin } from './plugins/toJsonPlugin.js';

const auditLogSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => uid('aud') },
    userId: { type: String, required: true },
    actorName: { type: String, required: true },
    action: { type: String, required: true, index: true },
    resourceType: { type: String, required: true, index: true },
    resourceId: { type: String, default: '' },
    ipAddress: { type: String, default: '127.0.0.1' },
    userAgent: { type: String, default: 'STACKYR-API/1.0' },
    timestamp: { type: String, default: () => new Date().toISOString(), index: true },
    metadata: { type: String, default: '' },
  },
  { timestamps: false }
);

const rejectMutation = function () {
  throw new Error('AuditLog collection is strictly append-only.');
};

auditLogSchema.pre(['updateOne', 'updateMany', 'findOneAndUpdate', 'deleteOne', 'deleteMany', 'findOneAndDelete'], rejectMutation);

auditLogSchema.plugin(toJsonPlugin);

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
