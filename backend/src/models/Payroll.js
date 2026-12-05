import mongoose from 'mongoose';
import { uid } from '../utils/uid.js';
import { toJsonPlugin } from './plugins/toJsonPlugin.js';

const payrollSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => uid('pay') },
    staffId: { type: String, ref: 'User', required: true, index: true },
    employeeName: { type: String, required: true },
    division: { type: String, enum: ['WEB', 'APPS', 'ALL'], default: 'WEB' },
    month: { type: String, required: true, trim: true },
    year: { type: Number, required: true },
    baseAmount: { type: Number, required: true, min: 0 },
    bonuses: { type: Number, default: 0, min: 0 },
    appMarginBonus: { type: Number, default: 0, min: 0 },
    allowances: { type: Number, default: 0, min: 0 },
    deductions: { type: Number, default: 0, min: 0 },
    netPayable: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: [
        'HR_DRAFT',
        'FOUNDER_REVIEW',
        'FOUNDER_APPROVED',
        'READY_FOR_PAYOUT',
        'PAID',
        'ON_HOLD',
        'REJECTED',
        'CANCELLED',
      ],
      default: 'HR_DRAFT',
      index: true,
    },
    transactionId: { type: String, default: '', trim: true, uppercase: true },
    paidBy: { type: String, ref: 'User', default: null },
    paidAt: { type: String, default: null },
    founderComment: { type: String, default: '' },
  },
  { timestamps: true }
);

payrollSchema.index(
  { staffId: 1, month: 1, year: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $ne: 'CANCELLED' } },
  }
);

payrollSchema.index(
  { transactionId: 1 },
  {
    unique: true,
    partialFilterExpression: { transactionId: { $gt: '' } },
  }
);

payrollSchema.plugin(toJsonPlugin);

export const Payroll = mongoose.model('Payroll', payrollSchema);
