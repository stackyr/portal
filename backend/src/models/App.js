import mongoose from 'mongoose';
import { uid } from '../utils/uid.js';
import { toJsonPlugin } from './plugins/toJsonPlugin.js';

const checklistItemSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    label: { type: String, required: true },
    done: { type: Boolean, default: false },
  },
  { _id: false }
);

const appSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => uid('app') },
    workspaceId: { type: String, ref: 'Workspace', required: true },
    name: { type: String, required: true, trim: true },
    packageName: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    platform: {
      type: String,
      enum: ['Flutter', 'Android', 'React Native', 'iOS'],
      default: 'Flutter',
    },
    version: { type: String, default: '1.0.0' },
    playConsoleStatus: { type: String, default: 'INTERNAL_TESTING' },
    admobStatus: { type: String, default: 'NOT_CONFIGURED' },
    releaseStage: {
      type: String,
      enum: ['IDEATION_ASO', 'DEVELOPMENT', 'CLOSED_TESTING', 'PLAY_REVIEW', 'LIVE'],
      default: 'DEVELOPMENT',
    },
    founderReleaseApproved: { type: Boolean, default: false },
    monthlyRevenueINR: { type: Number, default: 0, min: 0 },
    monthlyExpensesINR: { type: Number, default: 0, min: 0 },
    checklists: {
      IDEATION_ASO: { type: [checklistItemSchema], default: [] },
      DEVELOPMENT: { type: [checklistItemSchema], default: [] },
      CLOSED_TESTING: { type: [checklistItemSchema], default: [] },
      PLAY_REVIEW: { type: [checklistItemSchema], default: [] },
      LIVE: { type: [checklistItemSchema], default: [] },
    },
  },
  { timestamps: true }
);

appSchema.plugin(toJsonPlugin);

export const App = mongoose.model('App', appSchema);
