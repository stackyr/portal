import mongoose from 'mongoose';
import { uid } from '../utils/uid.js';
import { toJsonPlugin } from './plugins/toJsonPlugin.js';

const daySchema = new mongoose.Schema(
  {
    day: { type: Number, required: true, min: 1, max: 30 },
    status: { type: String, enum: ['PENDING', 'COMPLETED'], default: 'PENDING' },
    activeTesters: { type: Number, default: 0, min: 0 },
    note: { type: String, default: '' },
  },
  { _id: false }
);

const closedTestingTrackerSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => uid('tst') },
    appId: { type: String, ref: 'App', required: true, unique: true },
    startDate: { type: String, default: () => new Date().toISOString().slice(0, 10) },
    optedInTesters: { type: Number, default: 0, min: 0 },
    dailyActiveTesters: { type: Number, default: 0, min: 0 },
    retentionPercent: { type: Number, default: 0, min: 0 },
    issuesDiscovered: { type: Number, default: 0, min: 0 },
    notes: { type: String, default: '' },
    days: { type: [daySchema], default: [] },
  },
  { timestamps: true }
);

closedTestingTrackerSchema.plugin(toJsonPlugin);

export const ClosedTestingTracker = mongoose.model(
  'ClosedTestingTracker',
  closedTestingTrackerSchema
);
