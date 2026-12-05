import mongoose from 'mongoose';
import { uid } from '../utils/uid.js';
import { toJsonPlugin } from './plugins/toJsonPlugin.js';

const appRevenueSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => uid('rev') },
    appId: { type: String, ref: 'App', required: true, index: true },
    month: { type: String, required: true },
    year: { type: Number, required: true },
    admobINR: { type: Number, default: 0, min: 0 },
    iapINR: { type: Number, default: 0, min: 0 },
    otherRevenueINR: { type: Number, default: 0, min: 0 },
    platformFeeRatePercent: { type: Number, default: 15, min: 0 },
    customPlatformFeesINR: { type: Number, default: null },
    adSpendINR: { type: Number, default: 0, min: 0 },
    operationalCostINR: { type: Number, default: 0, min: 0 },
    squadCostINR: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

appRevenueSchema.plugin(toJsonPlugin);

export const AppRevenue = mongoose.model('AppRevenue', appRevenueSchema);
