import mongoose from 'mongoose';
import { uid } from '../utils/uid.js';
import { toJsonPlugin } from './plugins/toJsonPlugin.js';

const appBonusSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => uid('bon') },
    appId: { type: String, ref: 'App', required: true },
    month: { type: String, required: true },
    year: { type: Number, required: true },
    qualifyingMarginINR: { type: Number, required: true },
    bonusRuleLabel: { type: String, required: true },
    totalPoolINR: { type: Number, required: true, min: 0 },
    perMemberINR: { type: Number, required: true, min: 0 },
    beneficiaryIds: { type: [{ type: String, ref: 'User' }], default: [] },
    status: { type: String, enum: ['ATTACHED_TO_PAYROLL'], default: 'ATTACHED_TO_PAYROLL' },
    createdAt: { type: String, default: () => new Date().toISOString().slice(0, 10) },
  },
  { timestamps: { createdAt: 'systemCreatedAt', updatedAt: true } }
);

appBonusSchema.index({ appId: 1, month: 1, year: 1 }, { unique: true });

appBonusSchema.plugin(toJsonPlugin);

export const AppBonus = mongoose.model('AppBonus', appBonusSchema);
