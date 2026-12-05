import mongoose from 'mongoose';
import { uid } from '../utils/uid.js';
import { toJsonPlugin } from './plugins/toJsonPlugin.js';

const leaveRequestSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => uid('lv') },
    userId: { type: String, ref: 'User', required: true, index: true },
    employeeName: { type: String, required: true },
    division: { type: String, enum: ['WEB', 'APPS', 'ALL'], default: 'WEB' },
    leaveType: {
      type: String,
      enum: ['CASUAL', 'SICK', 'EARNED', 'UNPAID'],
      default: 'CASUAL',
    },
    fromDate: { type: String, required: true },
    toDate: { type: String, required: true },
    reason: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'],
      default: 'PENDING',
      index: true,
    },
    reviewerComment: { type: String, default: '' },
    reviewedBy: { type: String, ref: 'User', default: null },
  },
  { timestamps: true }
);

leaveRequestSchema.plugin(toJsonPlugin);

export const LeaveRequest = mongoose.model('LeaveRequest', leaveRequestSchema);
